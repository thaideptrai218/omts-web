import "server-only";
import { z } from "zod";
import * as c from "@/features/work-day-plans/contracts";
import { problemExtras } from "@/features/input-items/contracts";
import { idList } from "../operations/sales-report-plan";
import { getSessionGateway } from "../auth/session-gateway.instance";
import { createCsrfGuard } from "../auth/csrf-guard";
import { parseServerBackendConfig } from "../config/backend-config";
import { readBackendResponse } from "../backend/backend-response";
import { sameEmployeeSession } from "../employees/employee-session";

/**
 * The browser's door to Kế hoạch ngày làm (api/work-day-plans): the list of a period, one plan with its people, the plans of a day a person can be invited into, the choices of
 * the form (people in charge, availability of employees) and the writes (save, cancel, complete, lock and unlock the schedule, invite, confirm on behalf (a member, or an employee not yet on the plan), remove a member, people needed, outsider lines and
 * their payment). Each action names the backend call, who may make it and the shape the answer must have; query values are forwarded only for the names an action lists.
 * The API words its refusals in `detail`; the screens read it as `message`.
 */
const id = z.guid(), rowVersion = z.string().min(1).max(200);
const code = z.string().regex(/^[A-Za-z0-9._-]{1,30}$/).nullable().optional();
const text = (max: number) => z.string().max(max).nullable().optional();
const instant = z.iso.datetime({ offset: true });
const people = z.number().int().min(1).max(500);
const refusal = problemExtras.extend({ detail: problemExtras.shape.message });

type Access = { any: readonly (readonly [string, string])[] };
const assignments = (action: string): Access => ({ any: [["WORK_ASSIGNMENTS", action]] });
/** Paying an outsider line is a payroll act (the same right as paying wages), not a staffing one. */
const payroll: Access = { any: [["PAYROLL", "Create"]] };
/** The Accountant reads the plans and the outsider lines to pay with PAYROLL View; the API still answers for the zones and the plan. */
const readers: Access = { any: [["WORK_ASSIGNMENTS", "View"], ["PAYROLL", "View"]] };
const payrollView: Access = { any: [["PAYROLL", "View"]] };
/** Opening the attendance code of a plan and recording a person by hand is the person in charge's and the Owner's; the API still checks who that is. */
const plansView: Access = { any: [["WORK_ASSIGNMENTS", "View"]] };

type Query = Record<string, string>;
type Plan = { path: string; method: "GET" | "POST" | "PUT" | "DELETE"; access: Access; schema: z.ZodType; body?: unknown; expectedId?: string };
const P = "/api/work-day-plans";
const kindValues = new Set<string>(c.planKinds), statusValues = new Set<string>(c.planStatuses);
const guid = (value: string | undefined) => id.safeParse(value).success ? value! : undefined;

function forward(query: Query, names: readonly string[]) {
  const params = new URLSearchParams();
  for (const name of names) {
    const value = query[name];
    if (!value) continue;
    if (name === "zoneIds" || name === "employeeIds") for (const item of idList.parse(value)) params.append(name, item); else params.append(name, value);
  }
  return params.size ? `?${params}` : "";
}

type Read = (q: Query) => Plan;
const reads: Record<string, Read> = {
  plans: (q) => ({ path: `${P}${forward(q, ["from", "to", "zoneIds", "kind", "status"])}`, method: "GET", access: readers, schema: c.planList }),
  plan: (q) => ({ path: `${P}/${q.id}`, method: "GET", access: readers, schema: c.workDayPlan, expectedId: q.id }),
  "day-options": (q) => ({ path: `${P}/day-options${forward(q, ["date", "zoneIds"])}`, method: "GET", access: assignments("Create"), schema: c.planList }),
  "outsider-hires": (q) => ({ path: `${P}/outsider-hires${forward(q, ["paid", "zoneIds"])}`, method: "GET", access: payrollView, schema: c.outsiderHireList }),
  responsibles: (q) => ({ path: `${P}/responsibles${forward(q, ["zoneId"])}`, method: "GET", access: assignments("Create"), schema: c.responsibles }),
  "seeding-options": (q) => ({ path: `${P}/seeding-options${forward(q, ["zoneId", "date", "planId"])}`, method: "GET", access: assignments("Create"), schema: c.seedingOptions }),
  "seed-lot-options": (q) => ({ path: `${P}/seed-lot-options${forward(q, ["zoneId", "planId"])}`, method: "GET", access: assignments("Create"), schema: c.seedLotOptions }),
  "other-job-options": () => ({ path: `${P}/other-job-options`, method: "GET", access: assignments("Create"), schema: c.otherJobOptions }),
  "field-job-options": () => ({ path: `${P}/field-job-options`, method: "GET", access: assignments("Create"), schema: c.fieldJobOptions }),
  "work-shifts": () => ({ path: "/api/work-shifts", method: "GET", access: assignments("Create"), schema: c.workShiftOptions }),
  "session-current": (q) => ({ path: `${P}/${q.id}/attendance-sessions/current?action=${q.attendanceAction}`, method: "GET", access: plansView, schema: c.sessionLive }),
  availability: (q) => ({ path: `${P}/availability${forward(q, ["date", "employeeIds"])}`, method: "GET", access: assignments("Create"), schema: c.availability }),
};
const readNames = new Set(["action", "id", "planId", "from", "to", "zoneIds", "zoneId", "kind", "status", "date", "employeeIds", "paid", "attendanceAction"]);

const planBody = z.strictObject({
  kind: z.enum(["Nursery", "Seeding", "Other"]), code, workDate: z.iso.date(), startsAt: instant.nullable().optional(), expectedEndAt: instant.nullable().optional(),
  zoneId: id.nullable().optional(), raftId: id.nullable().optional(), nurseryBatchId: id.nullable().optional(), responsibleAccountId: id.nullable().optional(),
  requiredPeople: people, note: text(1000), clientOperationId: id.optional(),
  sourceNurseryBatchId: id.nullable().optional(), expectedQuantity: z.number().positive().max(1_000_000_000).nullable().optional(),
  nurseryAction: z.enum(c.nurseryActions).nullable().optional(), sourceSeedLotId: id.nullable().optional(), jobTypeId: id.nullable().optional(), workShiftId: id.nullable().optional(),
});
/** A Harvest plan is saved with the same body; the API reads only the end time, the person in charge, the people needed and the note of it. */
const updateBody = planBody.extend({ kind: z.enum(c.planKinds), rowVersion }).omit({ clientOperationId: true });
const outsiderBody = z.strictObject({ people, ratePerSession: z.number().int().min(0).max(1_000_000_000), payeeName: text(200), note: text(500), rowVersion: rowVersion.optional() });
const here = z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(100_000).nullable().optional() });
const payBody = z.strictObject({ paidAt: instant.nullable().optional(), method: z.enum(["Cash", "BankTransfer"]), cashAccountId: id.nullable().optional(), paidById: id.nullable().optional(), note: text(500) });

const write = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), body: planBody }),
  z.strictObject({ action: z.literal("update"), id, body: updateBody }),
  z.strictObject({ action: z.literal("cancel"), id, body: z.strictObject({ reason: text(500), rowVersion: rowVersion.nullable().optional() }) }),
  z.strictObject({ action: z.literal("complete"), id, body: z.strictObject({ rowVersion: rowVersion.nullable().optional() }) }),
  z.strictObject({ action: z.literal("lock"), id, body: z.strictObject({ confirmShort: z.boolean().optional(), rowVersion: rowVersion.nullable().optional() }) }),
  z.strictObject({ action: z.literal("unlock"), id, body: z.strictObject({ rowVersion: rowVersion.nullable().optional() }) }),
  z.strictObject({ action: z.literal("invite"), id, body: z.strictObject({ employeeIds: z.array(id).min(1).max(200), deadlineMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]) }) }),
  z.strictObject({ action: z.literal("confirm"), id, memberId: id, body: z.strictObject({ reason: z.string().trim().min(1).max(500), moveExisting: z.boolean().optional() }) }),
  z.strictObject({ action: z.literal("confirm-employee"), id, body: z.strictObject({ employeeId: id, reason: z.string().trim().min(1).max(500), moveExisting: z.boolean().optional() }) }),
  z.strictObject({ action: z.literal("remove-member"), id, memberId: id, body: z.strictObject({ reason: text(500) }) }),
  z.strictObject({ action: z.literal("required-people"), id, body: z.strictObject({ requiredPeople: people, rowVersion: rowVersion.nullable().optional() }) }),
  z.strictObject({ action: z.literal("outsider-add"), id, body: outsiderBody.omit({ rowVersion: true }) }),
  z.strictObject({ action: z.literal("outsider-update"), id, outsiderId: id, body: outsiderBody }),
  z.strictObject({ action: z.literal("outsider-remove"), id, outsiderId: id }),
  z.strictObject({ action: z.literal("outsider-pay"), id, outsiderId: id, body: payBody }),
  /** Điểm danh QR: the session of a plan (opened with the position of the browser), and a person recorded by hand (a reason is required after a refused scan). */
  z.strictObject({ action: z.literal("session-open"), id, body: z.strictObject({ action: z.enum(c.attendanceActions), browserLocation: here.nullable().optional() }) }),
  z.strictObject({ action: z.literal("session-extend"), id, sessionId: id }),
  z.strictObject({ action: z.literal("session-close"), id, sessionId: id }),
  z.strictObject({ action: z.literal("member-check-in"), id, memberId: id, body: z.strictObject({ reason: z.string().trim().max(500).nullable().optional() }) }),
  z.strictObject({ action: z.literal("member-check-out"), id, memberId: id, body: z.strictObject({ reason: z.string().trim().max(500).nullable().optional() }) }),
]);

function planWrite(p: z.infer<typeof write>): Plan {
  const own = (path: string, method: Plan["method"], access: Access, body?: unknown): Plan => ({ path, method, access, schema: c.workDayPlan, body, expectedId: "id" in p ? p.id : undefined });
  switch (p.action) {
    case "create": return own(P, "POST", assignments("Create"), p.body);
    case "update": return own(`${P}/${p.id}`, "PUT", assignments("Edit"), p.body);
    case "cancel": return own(`${P}/${p.id}/cancel`, "POST", assignments("Delete"), p.body);
    case "complete": return own(`${P}/${p.id}/complete`, "POST", assignments("Create"), p.body);
    case "lock": return own(`${P}/${p.id}/lock`, "POST", assignments("Create"), p.body);
    case "unlock": return own(`${P}/${p.id}/unlock`, "POST", assignments("Create"), p.body);
    case "invite": return own(`${P}/${p.id}/invite`, "POST", assignments("Create"), p.body);
    case "confirm": return own(`${P}/${p.id}/members/${p.memberId}/confirm`, "POST", assignments("Create"), p.body);
    case "confirm-employee": return own(`${P}/${p.id}/members/confirm-employee`, "POST", assignments("Create"), p.body);
    case "remove-member": return own(`${P}/${p.id}/members/${p.memberId}/remove`, "POST", assignments("Create"), p.body);
    case "required-people": return own(`${P}/${p.id}/required-people`, "PUT", assignments("Edit"), p.body);
    case "outsider-add": return own(`${P}/${p.id}/outsiders`, "POST", assignments("Create"), p.body);
    case "outsider-update": return own(`${P}/${p.id}/outsiders/${p.outsiderId}`, "PUT", assignments("Create"), p.body);
    case "outsider-remove": return own(`${P}/${p.id}/outsiders/${p.outsiderId}`, "DELETE", assignments("Create"));
    case "outsider-pay": return own(`${P}/${p.id}/outsiders/${p.outsiderId}/pay`, "POST", payroll, p.body);
    case "session-open": return { path: `${P}/${p.id}/attendance-sessions`, method: "POST", access: plansView, schema: c.sessionOpened, body: p.body };
    case "session-extend": return { path: `${P}/${p.id}/attendance-sessions/${p.sessionId}/extend`, method: "POST", access: plansView, schema: c.attendanceSession };
    case "session-close": return { path: `${P}/${p.id}/attendance-sessions/${p.sessionId}/close`, method: "POST", access: plansView, schema: c.attendanceSession };
    case "member-check-in": return own(`${P}/${p.id}/members/${p.memberId}/check-in`, "POST", plansView, p.body);
    case "member-check-out": return own(`${P}/${p.id}/members/${p.memberId}/check-out`, "POST", plansView, p.body);
  }
}

const allowed = (access: Access, identity: { subjectType: string }, functions: readonly { functionCode: string; action: string }[]) =>
  identity.subjectType === "CooperativeOwner" || identity.subjectType === "Staff" && access.any.some(([fn, action]) => functions.some((p) => p.functionCode === fn && p.action === action));

const invalid = (json: (body: unknown, status?: number) => Response) => json({ status: "invalid-input", code: "MSG01" }, 400);

/** Checks the values of a read and picks its plan; undefined = refuse (unknown action, repeated name, a value that is not what the name says). */
function readPlan(query: URLSearchParams): Plan | undefined {
  const values: Query = {};
  for (const key of new Set(query.keys())) {
    if (query.getAll(key).length !== 1 || !readNames.has(key)) return;
    values[key] = query.get(key)!;
  }
  const action = values.action;
  if (!action || !Object.hasOwn(reads, action)) return;
  if (action === "plan" && !guid(values.id)) return;
  if (action === "session-current" && (!guid(values.id) || !(c.attendanceActions as readonly string[]).includes(values.attendanceAction ?? ""))) return;
  for (const name of ["zoneId", "planId"]) if (values[name] && !guid(values[name])) return;
  for (const name of ["from", "to", "date"]) if (values[name] && !z.iso.date().safeParse(values[name]).success) return;
  if (["plans", "day-options"].includes(action) && (action === "plans" ? !values.from || !values.to : !values.date)) return;
  if (action === "availability" && (!values.date || !values.employeeIds)) return;
  if ((action === "responsibles" || action === "seeding-options" || action === "seed-lot-options") && !values.zoneId) return;
  if (action === "seeding-options" && !values.date) return;
  for (const name of ["zoneIds", "employeeIds"]) if (values[name] && !idList.safeParse(values[name]).success) return;
  if (values.paid && !["true", "false"].includes(values.paid)) return;
  if (values.kind && !kindValues.has(values.kind) || values.status && !statusValues.has(values.status)) return;
  return reads[action](values);
}

export async function handleWorkDayPlans(request: Request) {
  const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
  const gateway = getSessionGateway(), backend = parseServerBackendConfig(process.env);
  if (gateway.mode === "mock") return json({ status: "disabled" }, 404);
  if (backend.status !== "valid" || backend.config.source !== "api") return json({ status: "unavailable" }, 503);
  try {
    let plan: Plan | undefined, outgoing: BodyInit | undefined;
    if (request.method === "GET") {
      plan = readPlan(new URL(request.url).searchParams);
      if (!plan) return invalid(json);
    } else if (request.method === "POST") {
      const csrf = createCsrfGuard(process.env);
      if (csrf.status !== "available") return json({ status: "unavailable" }, 503);
      const check = await csrf.guard.check(request, { method: "POST", body: "json", maxBytes: 65_536, timeoutMs: 5000 });
      if (check.status !== "allowed") return json({ status: "rejected" }, check.status === "rejected" ? check.httpStatus : 503);
      const parsed = write.safeParse(check.body.readForValidation());
      if (!parsed.success) return invalid(json);
      plan = planWrite(parsed.data);
      if (plan.body !== undefined) outgoing = JSON.stringify(plan.body);
    } else return json({ status: "invalid-input" }, 405);

    const initial = await gateway.resolve(request.headers.get("cookie"));
    if (initial.status !== "resolved") return json({ status: initial.status === "unavailable" ? "unavailable" : "session-expired" }, initial.status === "unavailable" ? 503 : 401);
    const context = await gateway.application(request.headers.get("cookie"));
    if (context.status === "onboarding-required") return json({ status: "onboarding-required" }, 403);
    if (context.status !== "ready") return json({ status: "unavailable" }, 503);
    const { identity, permissions } = context.context;
    if (!allowed(plan.access, identity, permissions.functionPermissions)) return json({ status: "forbidden", code: "MSG02" }, 403);

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(Math.max(20_000, backend.config.timeoutMs))]);
    const response = await fetch(new URL(plan.path, backend.config.origin), { method: plan.method, body: outgoing, cache: "no-store", credentials: "omit", redirect: "error", signal,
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
    const value = plan.schema.safeParse(result.data);
    if (!value.success || plan.expectedId && (value.data as { id?: string }).id !== plan.expectedId) return json({ status: "invalid-response" }, 502);
    return json({ status: "success", data: value.data });
  } catch { return json({ status: "unavailable" }, 503); }
}
