import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { handleInbox } from "./inbox-http";
import { resolved, replacedSession } from "../employees/__tests__/employee-fixture";
const id = "122bb318-a72e-49aa-a8d7-a6169f889007";
function setup() {
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("OMTS_DATA_SOURCE", "api"); vi.stubEnv("OMTS_API_BASE_URL", "http://127.0.0.1:8081"); vi.stubEnv("OMTS_API_TIMEOUT_MS", "1000");
  vi.stubEnv("OMTS_WEB_ORIGIN", "http://localhost:3003"); vi.stubEnv("OMTS_WEB_COOKIE_PROFILE", "http-loopback-dev"); gateway.resolve.mockResolvedValue(resolved());
}
const request = (body: unknown, origin = "http://localhost:3003") => new Request("http://localhost:3003/api/inbox", { method: "POST", headers: { Origin: origin, "X-OMTS-Request": "web", "Content-Type": "application/json" }, body: JSON.stringify(body) });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });
it("projects only the signed-in caller's notification payload", async () => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ items: [{ id, type: "WaterAlert", title: "Cảnh báo", body: null, relatedRecordType: null, relatedRecordCode: null, createdAt: "2026-10-30T00:00:00Z", readAt: null, isMandatory: true, recipientAccountId: "hidden" }], total: 1, unreadCount: 1 }));
  const response = await handleInbox(new Request("http://localhost:3003/api/inbox?page=2")); expect(response.status).toBe(200); expect(JSON.stringify(await response.json())).not.toContain("recipientAccountId");
  expect(String(fetcher.mock.calls[0][0])).toBe("http://127.0.0.1:8081/api/me/notifications?page=2&pageSize=20"); expect(response.headers.get("cache-control")).toContain("no-store");
});
it.each(["?page=1&page=2", "?page=0", "?accountId=other", "?page=NaN"])("refuses forged query %s", async (query) => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch"); expect((await handleInbox(new Request(`http://localhost:3003/api/inbox${query}`))).status).toBe(400); expect(fetcher).not.toHaveBeenCalled();
});
it.each([{ action: "read", id }, { action: "read-all" }])("accepts bodyless upstream204 for a read command", async (body) => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 })); const response = await handleInbox(request(body));
  expect(response.status).toBe(200); expect(await response.json()).toEqual({ status: "success", data: { saved: true } }); expect(fetcher).toHaveBeenCalledTimes(1); expect(fetcher.mock.calls[0][1]?.body).toBeUndefined();
});
it("rejects foreign-origin writes and injected recipient IDs", async () => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch"); expect((await handleInbox(request({ action: "read-all" }, "https://other.test"))).status).toBe(403);
  expect((await handleInbox(request({ action: "read-all", accountId: id }))).status).toBe(400); expect(fetcher).not.toHaveBeenCalled();
});
it("drops even a successful write acknowledgement after session replacement", async () => {
  setup(); vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 })); gateway.resolve.mockResolvedValueOnce(resolved()).mockResolvedValueOnce(replacedSession());
  expect((await handleInbox(request({ action: "read-all" }))).status).toBe(401);
});
it("returns404 from a backend without the new endpoint without inventing data", async () => {
  setup(); vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ title: "Not Found", status: 404 }, { status: 404 }));
  expect((await handleInbox(new Request("http://localhost:3003/api/inbox"))).status).toBe(404);
});

const v2 = () => ({ id, type: "WATER_MEASUREMENT_OVERDUE", title: "English title", body: "English body", messageCode: "MSG-WATER-06",
  messageParams: { zone_name: "Ngọc Vừng", last_date: "2026-10-01" }, mandatory: false, relatedRecordType: "FarmingZone",
  relatedRecordId: id, relatedRecordCode: "DEMO-01", createdAt: "2026-10-30T00:00:00Z", readAt: null });
it("projects v2 atomic notification content without exposing recipient or raw English parameters", async () => {
  setup(); vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ items: [{ ...v2(), recipientAccountId: "private" }], page: 1, pageSize: 20, total: 1, unreadCount: 1 }));
  const r = await handleInbox(new Request("http://localhost:3003/api/inbox")), body = await r.json();
  expect(r.status).toBe(200); expect(body.data.items[0]).toMatchObject({ title: "Nhắc đo nước", isMandatory: false });
  expect(body.data.items[0].body).toContain("Ngọc Vừng"); expect(JSON.stringify(body)).not.toMatch(/private|English|messageParams/);
});
it("accepts v2 read item and read-all acknowledgements while checking the affected ID", async () => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ ...v2(), readAt: "2026-10-30T01:00:00Z" }))
    .mockResolvedValueOnce(Response.json({ markedRead: 2, unreadCount: 0 })).mockResolvedValueOnce(Response.json({ ...v2(), id: "122bb318-a72e-49aa-a8d7-a6169f889008" }));
  expect((await handleInbox(request({ action: "read", id }))).status).toBe(200);
  expect((await handleInbox(request({ action: "read-all" }))).status).toBe(200);
  expect((await handleInbox(request({ action: "read", id }))).status).toBe(502); expect(fetcher).toHaveBeenCalledTimes(3);
});
it("shows unreadable v2 parameters as the type's own plain sentence, never as a legacy row or the server's English, and keeps the rest of the list", async () => {
  setup(); vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ items: [{ ...v2(), isMandatory: true, messageParams: { zone_name: [] } }, { ...v2(), id: "122bb318-a72e-49aa-a8d7-a6169f889008" }], total: 2, unreadCount: 2 }));
  const response = await handleInbox(new Request("http://localhost:3003/api/inbox"));
  expect(response.status).toBe(200);
  const { data } = await response.json();
  expect(data.items[0]).toMatchObject({ title: "Nhắc đo nước", body: "Có vùng nuôi đã lâu chưa đo nước. Vui lòng đo và ghi kết quả.", isMandatory: false });
  expect(JSON.stringify(data)).not.toContain("English");
  expect(data.items[1].title).toBe("Nhắc đo nước");
});
it("rejects a read acknowledgement that still says unread and a mismatched page", async () => {
  setup(); vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(v2()))
    .mockResolvedValueOnce(Response.json({ items: [v2()], page: 1, pageSize: 20, total: 25, unreadCount: 1 }));
  expect((await handleInbox(request({ action: "read", id }))).status).toBe(502);
  expect((await handleInbox(new Request("http://localhost:3003/api/inbox?page=2"))).status).toBe(502);
});

it("opens by notification ID through a fresh backend access check, without marking it read", async () => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ notificationId: id, recordType: "WaterMeasurement", recordId: id, recordCode: null, zoneId: id, rawUrl: "https://untrusted.test", recipientAccountId: "private" }));
  const response = await handleInbox(new Request(`http://localhost:3003/api/inbox?open=${id}`));
  expect(response.status).toBe(200); expect(String(fetcher.mock.calls[0][0])).toBe(`http://127.0.0.1:8081/api/me/notifications/${id}/open`);
  expect(fetcher.mock.calls[0][1]?.method).toBe("GET"); expect(fetcher).toHaveBeenCalledTimes(1); expect(JSON.stringify(await response.json())).not.toMatch(/private|untrusted/);
});
it.each([`?open=${id}&open=${id}`, `?open=${id}&page=1`, "?open=../accounts", `?open=${id}&recordId=${id}`])("rejects forged open query %s", async (query) => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch"); expect((await handleInbox(new Request(`http://localhost:3003/api/inbox${query}`))).status).toBe(400); expect(fetcher).not.toHaveBeenCalled();
});
it.each([403,404])("preserves the backend open denial %s without a read request", async (status) => {
  setup(); const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ code: status === 403 ? "MSG-GEN-08" : "MSG-ACCOUNT-22" }, { status }));
  expect((await handleInbox(new Request(`http://localhost:3003/api/inbox?open=${id}`))).status).toBe(status); expect(fetcher).toHaveBeenCalledTimes(1);
});
it("rejects a mismatched notification and a replaced session while opening", async () => {
  setup(); vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ notificationId: "122bb318-a72e-49aa-a8d7-a6169f889008", recordType: "Account", recordId: id, recordCode: null, zoneId: null }))
    .mockResolvedValueOnce(Response.json({ notificationId: id, recordType: "Account", recordId: id, recordCode: null, zoneId: null }));
  expect((await handleInbox(new Request(`http://localhost:3003/api/inbox?open=${id}`))).status).toBe(502);
  gateway.resolve.mockResolvedValueOnce(resolved()).mockResolvedValueOnce(replacedSession());
  expect((await handleInbox(new Request(`http://localhost:3003/api/inbox?open=${id}`))).status).toBe(401);
});
