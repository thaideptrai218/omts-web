import "server-only";
import { z } from "zod";
import * as c from "@/features/attendance-sheet/contracts";
import { problemExtras } from "@/features/input-items/contracts";
import { idList } from "../operations/sales-report-plan";
import { getSessionGateway } from "../auth/session-gateway.instance";
import { createCsrfGuard } from "../auth/csrf-guard";
import { parseServerBackendConfig } from "../config/backend-config";
import { readBackendResponse } from "../backend/backend-response";
import { sameEmployeeSession } from "../employees/employee-session";
import { withBrowserPhotos } from "../public/browser-photo-urls";

/**
 * The browser's door to the attendance sheet (api/attendance): the sheet of a period, the people of a plan, the history of a day, the requests of employees, and the writes (mark one card or
 * many, clear, move to another plan, review requests). Each action names the backend call, who may make it (ATTENDANCE View for reads, Edit for writes; the API still answers for the
 * zones) and the shape the answer must have; query values are forwarded only for the names an action lists. The API words its refusals in `detail`; the screens read it as `message`.
 */
const id = z.guid(), rowVersion = z.string().min(1).max(200);
const text = (max: number) => z.string().max(max).nullable().optional();
const clock = z.string().regex(/^\d{2}:\d{2}$/);
const refusal = problemExtras.extend({ detail: problemExtras.shape.message });

type Access = { any: readonly (readonly [string, string])[] };
const view: Access = { any: [["ATTENDANCE", "View"]] };
const edit: Access = { any: [["ATTENDANCE", "Edit"]] };
/** No staff grant opens the location settings: only the Owner passes. */
const owner: Access = { any: [] };

type Query = Record<string, string>;
type Call = { path: string; method: "GET" | "POST" | "PUT"; access: Access; schema: z.ZodType; body?: unknown };
const A = "/api/attendance";

function forward(query: Query, names: readonly string[]) {
  const params = new URLSearchParams();
  for (const name of names) {
    const value = query[name];
    if (!value) continue;
    if (name === "zoneIds") for (const item of idList.parse(value)) params.append(name, item);
    else if (name === "types") for (const item of value.split(",")) params.append(name, item);
    else params.append(name, value);
  }
  return params.size ? `?${params}` : "";
}

const reads: Record<string, (q: Query) => Call> = {
  sheet: (q) => ({ path: `${A}/sheet${forward(q, ["from", "to", "zoneIds", "search", "suspiciousOnly"])}`, method: "GET", access: view, schema: c.attendanceSheet }),
  "plan-people": (q) => ({ path: `${A}/plans/${q.planId}/people`, method: "GET", access: view, schema: c.sheetPeople }),
  history: (q) => ({ path: `${A}/history${forward(q, ["employeeId", "day"])}`, method: "GET", access: view, schema: c.historyList }),
  "location-settings": () => ({ path: "/api/attendance-location-settings", method: "GET", access: owner, schema: c.locationSettings }),
  requests: (q) => ({ path: `${A}/requests${forward(q, ["statusId", "types", "search", "sentFrom", "sentTo"])}`, method: "GET", access: view, schema: c.requestList }),
};
const readNames = new Set(["action", "from", "to", "zoneIds", "search", "planId", "employeeId", "day", "statusId", "types", "sentFrom", "sentTo", "suspiciousOnly"]);

const card = { employeeId: id, date: z.iso.date(), planId: id.nullable().optional() };
const write = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("mark"),
    body: z.strictObject({
      ...card, mark: z.enum(["Present", "ExcusedLeave", "UnexcusedLeave"]), checkIn: clock.nullable().optional(), checkOut: clock.nullable().optional(), reason: text(1000),
      substituteEmployeeId: id.nullable().optional(),
    }),
  }),
  z.strictObject({
    action: z.literal("mark-bulk"),
    body: z.strictObject({ items: z.array(z.strictObject(card)).min(1).max(100), checkIn: clock.nullable().optional(), checkOut: clock.nullable().optional(), reason: text(1000) }),
  }),
  z.strictObject({ action: z.literal("clear"), body: z.strictObject(card) }),
  z.strictObject({ action: z.literal("move"), body: z.strictObject({ employeeId: id, date: z.iso.date(), toPlanId: id, at: clock.nullable().optional() }) }),
  z.strictObject({
    action: z.literal("location-settings"),
    body: z.strictObject({
      radiusMeters: z.number().int().min(c.radiusLimits.min).max(c.radiusLimits.max), gpsAllowanceMeters: z.number().int().min(c.gpsAllowanceLimits.min).max(c.gpsAllowanceLimits.max), sessionMinutes: z.number().int().min(c.sessionMinuteLimits.min).max(c.sessionMinuteLimits.max), requireLocation: z.boolean(), rowVersion,
    }),
  }),
  z.strictObject({
    action: z.literal("review"),
    body: z.strictObject({ items: z.array(z.strictObject({ id, rowVersion })).min(1).max(100), approved: z.boolean(), response: text(500) }),
  }),
]);

function writeCall(p: z.infer<typeof write>): Call {
  switch (p.action) {
    case "mark": return { path: `${A}/cards`, method: "PUT", access: edit, schema: c.saved, body: p.body };
    case "mark-bulk": return { path: `${A}/cards/bulk`, method: "POST", access: edit, schema: c.saved, body: p.body };
    case "clear": return { path: `${A}/cards/clear`, method: "POST", access: edit, schema: c.saved, body: p.body };
    case "move": return { path: `${A}/cards/move`, method: "POST", access: edit, schema: c.saved, body: p.body };
    case "location-settings": return { path: "/api/attendance-location-settings", method: "PUT", access: owner, schema: c.locationSettingsSaved, body: p.body };
    case "review": return { path: `${A}/requests/review`, method: "POST", access: edit, schema: c.reviewOutcomes, body: p.body };
  }
}

const allowed = (access: Access, identity: { subjectType: string }, functions: readonly { functionCode: string; action: string }[]) =>
  identity.subjectType === "CooperativeOwner" || identity.subjectType === "Staff" && access.any.some(([fn, action]) => functions.some((p) => p.functionCode === fn && p.action === action));

const invalid = (json: (body: unknown, status?: number) => Response) => json({ status: "invalid-input", code: "MSG01" }, 400);
const date = z.iso.date();

/** Checks the values of a read and picks its call; undefined = refuse (unknown action, repeated name, a value that is not what the name says). */
function readCall(query: URLSearchParams): Call | undefined {
  const values: Query = {};
  for (const key of new Set(query.keys())) {
    if (query.getAll(key).length !== 1 || !readNames.has(key)) return;
    values[key] = query.get(key)!;
  }
  const action = values.action;
  if (!action || !Object.hasOwn(reads, action)) return;
  for (const name of ["from", "to", "day", "sentFrom", "sentTo"]) if (values[name] && !date.safeParse(values[name]).success) return;
  for (const name of ["planId", "employeeId"]) if (values[name] && !id.safeParse(values[name]).success) return;
  if (action === "sheet" && (!values.from || !values.to)) return;
  if (action === "plan-people" && !values.planId) return;
  if (action === "history" && (!values.employeeId || !values.day)) return;
  if (values.suspiciousOnly && !["true", "false"].includes(values.suspiciousOnly)) return;
  if (values.zoneIds && !idList.safeParse(values.zoneIds).success) return;
  if (values.statusId && !["3801", "3802", "3803"].includes(values.statusId)) return;
  if (values.types && !values.types.split(",").every((type) => (c.requestTypes as readonly string[]).includes(type))) return;
  if (values.search && values.search.length > 100) return;
  return reads[action](values);
}

export async function handleAttendanceSheet(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
  const gateway = getSessionGateway(), backend = parseServerBackendConfig(process.env);
  if (gateway.mode === "mock") return json({ status: "disabled" }, 404);
  if (backend.status !== "valid" || backend.config.source !== "api") return json({ status: "unavailable" }, 503);
  try {
    let call: Call | undefined, outgoing: BodyInit | undefined;
    if (request.method === "GET") {
      call = readCall(new URL(request.url).searchParams);
      if (!call) return invalid(json);
    } else if (request.method === "POST") {
      const csrf = createCsrfGuard(process.env);
      if (csrf.status !== "available") return json({ status: "unavailable" }, 503);
      const check = await csrf.guard.check(request, { method: "POST", body: "json", maxBytes: 65_536, timeoutMs: 5000 });
      if (check.status !== "allowed") return json({ status: "rejected" }, check.status === "rejected" ? check.httpStatus : 503);
      const parsed = write.safeParse(check.body.readForValidation());
      if (!parsed.success) return invalid(json);
      call = writeCall(parsed.data);
      outgoing = JSON.stringify(call.body);
    } else return json({ status: "invalid-input" }, 405);

    const initial = await gateway.resolve(request.headers.get("cookie"));
    if (initial.status !== "resolved") return json({ status: initial.status === "unavailable" ? "unavailable" : "session-expired" }, initial.status === "unavailable" ? 503 : 401);
    const context = await gateway.application(request.headers.get("cookie"));
    if (context.status === "onboarding-required") return json({ status: "onboarding-required" }, 403);
    if (context.status !== "ready") return json({ status: "unavailable" }, 503);
    const { identity, permissions } = context.context;
    if (!allowed(call.access, identity, permissions.functionPermissions)) return json({ status: "forbidden", code: "MSG02" }, 403);

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(Math.max(20_000, backend.config.timeoutMs))]);
    const response = await fetch(new URL(call.path, backend.config.origin), { method: call.method, body: outgoing, cache: "no-store", credentials: "omit", redirect: "error", signal,
      headers: { Accept: "application/json", Authorization: `Bearer ${initial.session.readAccessTokenForBackend()}`, ...(outgoing ? { "Content-Type": "application/json" } : {}) } });
    const copy = response.ok ? undefined : response.clone();
    const result = await readBackendResponse(response, "profileRead", true, true);
    const current = await gateway.resolve(request.headers.get("cookie"));
    if (!(current.status === "resolved" && sameEmployeeSession(initial.session, current.session))) return json({ status: "session-expired" }, 401);
    if (result.status === "http-error") {
      const raw = copy ? refusal.safeParse(await copy.json().catch(() => undefined)).data : undefined;
      const problem = raw ? (({ detail: sentence, ...rest }) => ({ ...rest, message: rest.message ?? sentence }))(raw) : undefined;
      return json({ status: "rejected", code: result.code, ...(problem ? { problem } : {}) }, result.httpStatus);
    }
    if (result.status !== "success" || ![200, 201].includes(result.httpStatus)) return json({ status: "unavailable" }, 503);
    const value = call.schema.safeParse(result.data);
    if (!value.success) return json({ status: "invalid-response" }, 502);
    return json({ status: "success", data: withBrowserPhotos(value.data, backend.config.origin) });
  } catch { return json({ status: "unavailable" }, 503); }
}
