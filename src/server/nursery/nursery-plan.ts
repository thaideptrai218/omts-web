import "server-only";
import { z } from "zod";
import { idList } from "@/server/operations/sales-report-plan";
import { nurseryDetail, nurseryHistory, nurseryList, nurseryLots, nurserySaved, responsiblePeople } from "./nursery-response-schemas";

const guid = z.guid();
const quantity = z.number().finite().nonnegative().refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "Chỉ nhập tối đa 2 chữ số thập phân.");
const positive = quantity.refine(value => value > 0, "Số lượng phải lớn hơn 0.");
const reason = z.string().trim().min(1).max(1000);
const rowVersion = z.string().min(1).max(200);
// `crew`: the employees who did the nursery work (optional, max 100); `replaceCrew` on an edit sets exactly that list (none = clear).
const crew = z.array(guid).max(100).refine(ids => new Set(ids).size === ids.length);
// `workDayPlanId`: the plan the batch is started from (the API takes its crew from the plan and ignores `crew`).
// Started from a plan, the seed lot and the start date come from the plan and are not sent; without a plan both are required.
export const createValues = z.strictObject({ seedLotId: guid.optional(), quantity: positive, startDate: z.iso.date().optional(), note: z.string().max(1000).optional(), crew: crew.optional(), responsibleAccountId: guid.optional(), workDayPlanId: guid.optional() })
  .refine(values => values.workDayPlanId !== undefined || (values.seedLotId !== undefined && values.startDate !== undefined), { path: ["seedLotId"], message: "Chọn lô giống và ngày bắt đầu." });
export const updateValues = z.strictObject({ quantity: positive.optional(), startDate: z.iso.date().optional(), note: z.string().max(1000).optional(), rowVersion,
  keepPhotoIds: z.array(guid).max(3).optional(), crew: crew.optional(), replaceCrew: z.boolean().optional(), responsibleAccountId: guid.optional() });
// V2: completing a nursery only records survivors, date and photos; no raft allocation.
// The Cooperative Owner may complete while employees are not checked out yet (MSG-LABOR-37), with a reason.
// `workDayPlanId`: the "Hoàn tất ươm" plan the batch is completed from (BR-NURSERY-02); its date is the completion date, so `completedOn` is not sent.
export const completeValues = z.strictObject({ survivors: quantity, completedOn: z.iso.date().optional(), workDayPlanId: guid.optional(), rowVersion, ownerApproved: z.boolean().optional(), approvalReason: z.string().trim().min(1).max(1000).optional() });
const cancelValues = z.strictObject({ reason, rowVersion });
const survivorsValues = z.strictObject({ survivors: quantity, reason, rowVersion });
const closeValues = z.strictObject({ reason: z.string().trim().max(1000).optional(), rowVersion });
const querySchema = z.strictObject({ action: z.enum(["list", "detail", "seed-lots", "history", "create", "update", "cancel", "complete", "survivors", "close", "photo", "responsible-people"]),
  id: guid.optional(), zoneId: guid.optional(), zoneIds: idList.optional(), status: z.enum(["all", "nursing", "completed", "closed", "cancelled"]).optional(),
  from: z.iso.date().optional(), to: z.iso.date().optional(), search: z.string().max(200).optional(),
  page: z.coerce.number().int().positive().max(100000).optional(), pageSize: z.coerce.number().int().positive().max(100).optional(),
  sortBy: z.enum(["code", "startDate", "quantityIn", "status"]).optional(), sortDir: z.enum(["asc", "desc"]).optional(),
  stage: z.enum(["start", "completion"]).optional(), photoId: guid.optional(),
});
export type NurseryPlan = { action: string; id?: string; zoneId?: string; method: "GET" | "POST" | "PUT"; path: string;
  permission: "View" | "Create" | "Edit"; schema: z.ZodType; validator?: z.ZodType; multipart?: boolean; stage?: "start" | "completion"; photoId?: string };
export function planNursery(method: string, query: URLSearchParams): NurseryPlan | undefined {
  if ([...query.keys()].length !== new Set(query.keys()).size) return;
  const result = querySchema.safeParse(Object.fromEntries(query));
  if (!result.success) return;
  const { action, id, zoneId, zoneIds, stage, photoId, ...filters } = result.data;
  // `zoneIds` (several zones of the header) only narrows the list; the backend intersects it with the zones the caller may read, so no single zone is checked here.
  const base = { action, id, zoneId, method: "GET" as const, permission: "View" as const };
  const basePath = "/api/nursery-batches";
  if (method === "GET" && action === "list" && !id && !stage && !photoId) {
    if (zoneId && zoneIds) return;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, zoneId })) if (value !== undefined) params.set(key, String(value));
    for (const zone of zoneIds ?? []) params.append("zoneIds", zone);
    return { ...base, path: `${basePath}?${params}`, schema: nurseryList };
  }
  if (zoneIds || Object.values(filters).some(value => value !== undefined)) return;
  if (method === "GET" && action === "seed-lots" && zoneId && !id && !stage && !photoId) return { ...base, path: `${basePath}/seed-lots?zoneId=${zoneId}`, schema: nurseryLots };
  if (method === "POST" && action === "create" && zoneId && !id && !stage && !photoId) return { ...base, method: "POST", permission: "Create", path: `/api/zones/${zoneId}/nursery-batches`, schema: nurserySaved, validator: createValues, multipart: true };
  if (method === "GET" && action === "responsible-people" && zoneId && !id && !stage && !photoId) return { ...base, path: `/api/zones/${zoneId}/responsible-people`, schema: responsiblePeople };
  if (!id || !zoneId) return;
  if (method === "GET" && action === "photo" && photoId && stage) return { ...base, path: `${basePath}/${id}`, schema: nurseryDetail, stage, photoId };
  if (stage || photoId) return;
  if (method === "GET" && ["detail", "history"].includes(action)) return { ...base, path: `${basePath}/${id}${action === "history" ? "/history" : ""}`, schema: action === "history" ? nurseryHistory : nurseryDetail };
  if (method !== "POST") return;
  if (action === "update" || action === "complete") return { ...base, method: action === "update" ? "PUT" : "POST", permission: action === "complete" ? "Create" : "Edit",
    path: `${basePath}/${id}${action === "complete" ? "/complete" : ""}`, schema: nurserySaved, validator: action === "complete" ? completeValues : updateValues, multipart: true };
  const validators: Record<string, z.ZodType> = { cancel: cancelValues, survivors: survivorsValues, close: closeValues };
  if (validators[action]) return { ...base, method: "POST", permission: "Edit", path: `${basePath}/${id}/${action}`, schema: nurserySaved, validator: validators[action] };
}
