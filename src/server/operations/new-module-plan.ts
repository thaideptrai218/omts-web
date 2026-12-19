import "server-only";
import { z } from "zod";
import * as c from "@/features/operations/new-module-contracts";
import * as w from "@/features/operations/workforce-contracts";
import * as t from "@/features/trader-purchases/contracts";
import type { OperationArea } from "@/features/operations/permissions";
import type { OperationPlan } from "./operation-plan";
import { salesV2Plan } from "./sales-v2-plan";

const requestQuery = z.strictObject({ action: z.enum(["list", "mine", "detail", "mine-detail", "staffing", "staffing-employees"]).default("list"), id: z.guid().optional(), day: z.iso.date().optional(),
  status: c.requestStatusFilterSchema.optional(), page: z.string().regex(/^[1-9]\d{0,6}$/).default("1"), pageSize: z.string().regex(/^[1-9]\d?$/).default("20") });
const workforceQuery = z.strictObject({ action: z.enum(["list", "lookups", "leaves", "settings", "staff", "attendance", "work-shifts", "work-plan-settings"]).default("list"), day: z.iso.date().optional(), employeeId: z.guid().optional() });
/** The correction of one day: the day is part of the backend path, the rest is the body. */
const correctDay = z.strictObject({ day: z.iso.date(), payload: w.correctAttendanceSchema });
const mineQuery = z.strictObject({ action: z.literal("list").default("list"), from: z.iso.date(), to: z.iso.date() }).refine((v) => v.to >= v.from && Date.parse(v.to) - Date.parse(v.from) <= 62 * 86_400_000);
const mutation = z.strictObject({ action: z.string(), id: z.guid().optional(), zoneId: z.guid().optional(), body: z.unknown().default({}) });
const done = z.object({ done: z.literal(true) }), empty = z.strictObject({});

export function planNewModule(area: OperationArea, method: string, query: URLSearchParams, input?: unknown): OperationPlan | undefined {
  if (["sales-products"].includes(area)) return salesV2Plan(area as "sales-products", method, query);
  if (new Set(query.keys()).size !== [...query.keys()].length) return undefined;
  if (method === "POST") {
    const parsed = mutation.safeParse(input);
    if (query.size || !parsed.success) return undefined;
    const { action, id, zoneId, body } = parsed.data;
    const write = (path: string, validator: z.ZodType, schema: z.ZodType, permission: string, verb: OperationPlan["method"] = "POST", bodyless = false): OperationPlan | undefined => {
      const values = validator.safeParse(body);
      return values.success ? { area, action, path, method: verb, permission, zoneId, schema, ...(bodyless ? {} : { body: values.data }) } : undefined;
    };
    if (area === "purchase-requests" && !zoneId) {
      if (action === "submit" && !id) return write("/api/me/purchase-requests", t.placeRequestSchema, t.requestSavedSchema, "Submit");
      // The Owner's staffing plan: the backend assigns the chosen employees at once and the request stays "Chờ phản hồi".
      if (id && action === "staffing") return write(`/api/purchase-requests/${id}/staffing`, c.staffingPlanSchema, c.staffingSchema, "Respond");
      // The Owner places a request for a customer who ordered by phone or in person, proposes other terms, and cancels a request the Owner placed.
      if (action === "place" && !id) return write("/api/purchase-requests", c.placeForCustomerSchema, c.requestPlacedSchema, "Respond");
      if (id && action === "propose") { const plan = write(`/api/purchase-requests/${id}/propose`, c.proposeRequestSchema, c.purchaseRequestSchema, "Respond"); return plan && { ...plan, expectedId: id }; }
      if (id && action === "owner-cancel") { const plan = write(`/api/purchase-requests/${id}/cancel`, c.ownerCancelRequestSchema, c.purchaseRequestSchema, "Respond"); return plan && { ...plan, expectedId: id }; }
      if (id && ["accept", "decline", "cancel"].includes(action)) {
        // Chủ HTX trả lời bằng /accept hoặc /decline (đúng backend); thương lái hủy qua /api/me. Không có endpoint nhân lực/ca làm trong develop.
        const plan = action === "cancel" ? write(`/api/me/purchase-requests/${id}/cancel`, t.cancelRequestSchema, t.traderRequestSchema, "CancelMine")
          : write(`/api/purchase-requests/${id}/${action}`, action === "accept" ? c.acceptRequestSchema : c.declineRequestSchema, c.purchaseRequestSchema, "Respond");
        return plan && { ...plan, expectedId: id };
      }
    }
    if (area === "my-work" && !zoneId) {
      if (action === "leave" && !id) return write("/api/me/leave-requests", c.requestLeaveSchema, c.leaveSchema, "Mine");
      if (action === "cancel-leave" && id) { const plan = write(`/api/me/leave-requests/${id}`, empty, c.leaveSchema, "Mine", "DELETE", true); return plan && { ...plan, expectedId: id }; }
    }
    if (area === "workforce") {
      if (action === "assign" && !id && zoneId) return write("/api/workforce/assignments", c.assignWorkSchema, z.array(c.assignmentSchema), "Create");
      if (action === "crew" && !id && zoneId) { const plan = write("/api/workforce/crew-job", c.crewWorkSchema, done, "Edit"); return plan && { ...plan, noContent: true }; }
      if (action === "remove" && id && zoneId) { const plan = write(`/api/workforce/assignments/${id}`, empty, done, "Delete", "DELETE", true); return plan && { ...plan, noContent: true }; }
      if (["check-in", "check-out"].includes(action) && id && zoneId) {
        const plan = write(`/api/workforce/assignments/${id}/${action}`, z.strictObject({ qrCode: z.string().max(200).nullable() }), c.assignmentSchema, "AttendanceCreate"); return plan && { ...plan, expectedId: id };
      }
      if (action === "review-leave" && id && !zoneId) { const plan = write(`/api/workforce/leave-requests/${id}/review`, c.reviewLeaveSchema, c.leaveSchema, "AttendanceEdit"); return plan && { ...plan, expectedId: id }; }
      if (action === "settings" && !id && !zoneId) return write("/api/attendance-settings", c.saveAttendanceSettingsSchema, c.attendanceSettingsSavedSchema, "Owner");
      // The named work shifts of the farm: the Owner adds, changes and deletes them.
      if (action === "shift-create" && !id && !zoneId) { const plan = write("/api/work-shifts", c.saveWorkShiftSchema.omit({ rowVersion: true }), c.workShiftSavedSchema, "Owner"); return plan; }
      if (action === "shift-change" && id && !zoneId) { const plan = write(`/api/work-shifts/${id}`, c.saveWorkShiftSchema.required({ rowVersion: true }), c.workShiftSavedSchema, "Owner", "PUT"); return plan && { ...plan, expectedId: id }; }
      if (action === "shift-delete" && id && !zoneId) { const plan = write(`/api/work-shifts/${id}`, empty, done, "Owner", "DELETE", true); return plan && { ...plan, noContent: true }; }
      // Phase B (HR): crew start, Staff attendance and the Owner correction of one day.
      if (action === "crew-start" && !id && zoneId) return write("/api/workforce/crew-start", w.crewStartSchema, z.array(c.assignmentSchema), "AttendanceCreate");
      if (["staff-check-in", "staff-check-out"].includes(action) && id && !zoneId) return write(`/api/workforce/staff/${id}/${action.slice(6)}`, z.strictObject({ qrCode: z.string().max(200).nullable() }), w.staffAttendanceSchema, "AttendanceCreate");
      if (action === "correct" && id && !zoneId) {
        const values = correctDay.safeParse(body);
        return values.success ? { area, action, path: `/api/workforce/attendance/${id}/${values.data.day}`, method: "PUT", permission: "AttendanceEdit", schema: w.attendanceCorrectedSchema, body: values.data.payload } : undefined;
      }
    }
    return undefined;
  }
  if (method !== "GET") return undefined;
  const values = Object.fromEntries(query);
  if (area === "purchase-requests") {
    const q = requestQuery.safeParse(values);
    if (!q.success) return undefined;
    if (q.data.action === "staffing" || q.data.action === "staffing-employees") {
      // Both are the Owner's: the chosen employees of one request, and the employees offered for the day of its plan.
      if (!q.data.id || query.has("status") || query.has("page") || query.has("pageSize")) return undefined;
      if (q.data.action === "staffing") return q.data.day ? undefined : { area, action: "staffing", method: "GET", path: `/api/purchase-requests/${q.data.id}/staffing`, permission: "Respond", schema: c.staffingChosenSchema };
      return q.data.day ? { area, action: "staffing-employees", method: "GET", path: `/api/purchase-requests/staffing-employees?day=${q.data.day}&purchaseRequestId=${q.data.id}`, permission: "Respond", schema: c.staffingEmployeesSchema } : undefined;
    }
    if (q.data.day) return undefined;
    const mine = q.data.action.startsWith("mine"), detail = q.data.action.endsWith("detail");
    if (detail !== !!q.data.id || detail && (query.has("status") || query.has("page") || query.has("pageSize"))) return undefined;
    const search = new URLSearchParams({ page: q.data.page, pageSize: q.data.pageSize });
    if (mine) {
      // Backend: GET /api/me/purchases (MyPurchases) có phân trang nhưng không lọc trạng thái; lọc trạng thái là việc của màn hình.
      if (q.data.status) return undefined;
      return detail
        ? { area, action: q.data.action, method: "GET", path: `/api/me/purchase-requests/${q.data.id}`, permission: "Mine", schema: t.traderRequestSchema, expectedId: q.data.id }
        : { area, action: q.data.action, method: "GET", path: `/api/me/purchases?${search}`, permission: "Mine", schema: t.myPurchasesSchema };
    }
    const path = "/api/purchase-requests";
    // Backend lọc theo statusId (3201..3204); web giữ tên tham số `status`.
    if (q.data.status) search.set("statusId", q.data.status);
    return { area, action: q.data.action, method: "GET", path: detail ? `${path}/${q.data.id}` : `${path}?${search}`,
      permission: "Review", schema: detail ? c.purchaseRequestSchema : c.purchaseRequestPageSchema, expectedId: detail ? q.data.id : undefined };
  }
  if (area === "workforce") {
    const q = workforceQuery.safeParse(values);
    if (q.success && q.data.action === "staff" && !q.data.employeeId) return { area, action: "staff", method: "GET", path: `/api/workforce/staff-attendance${q.data.day ? `?day=${q.data.day}` : ""}`, permission: "View", schema: z.array(w.staffAttendanceSchema) };
    if (q.success && q.data.action === "attendance") return q.data.employeeId && q.data.day ? { area, action: "attendance", method: "GET", path: `/api/workforce/attendance/${q.data.employeeId}/${q.data.day}`, permission: "AttendanceEdit", schema: w.attendanceDaySchema } : undefined;
    if (q.success && !q.data.employeeId && !q.data.day && q.data.action === "work-shifts") return { area, action: "work-shifts", method: "GET", path: "/api/work-shifts", permission: "View", schema: c.workShiftListSchema };
    if (q.success && !q.data.employeeId && !q.data.day && q.data.action === "work-plan-settings") return { area, action: "work-plan-settings", method: "GET", path: "/api/work-plan-settings", permission: "Owner", schema: c.workPlanSettingsSchema };
    if (!q.success || q.data.employeeId || ["list", "lookups"].includes(q.data.action) !== !!q.data.day) return undefined;
    return { area, action: q.data.action, method: "GET", path: q.data.action === "list" ? `/api/workforce/assignments?day=${q.data.day}` : q.data.action === "lookups" ? `/api/workforce/lookups?day=${q.data.day}`
      : q.data.action === "leaves" ? "/api/workforce/leave-requests" : "/api/attendance-settings", permission: ["list", "lookups"].includes(q.data.action) ? "View" : q.data.action === "leaves" ? "AttendanceEdit" : q.data.action === "settings" ? "View" : "Owner",
      schema: q.data.action === "list" ? z.array(c.assignmentSchema) : q.data.action === "lookups" ? c.workforceLookupsSchema : q.data.action === "leaves" ? z.array(c.leaveSchema) : c.attendanceSettingsSchema };
  }
  if (area === "my-work") {
    const q = mineQuery.safeParse(values);
    if (!q.success) return undefined;
    return { area, action: q.data.action, method: "GET", path: `/api/me/workforce?from=${q.data.from}&to=${q.data.to}`, permission: "Mine", schema: c.myWorkSchema };
  }
}
