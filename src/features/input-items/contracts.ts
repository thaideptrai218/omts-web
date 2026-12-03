import { z } from "zod";
import { legacyVatField } from "./vat-rate";

/**
 * Shapes of the Vật tư & Giống module of the backend (items, units, groups, settings, movements, seed lots, issues), as the BFF at
 * /api/input-items hands them over. Quantities are in the unit they are shown in unless named base; times are ISO-8601 with offset.
 */
const id = z.guid(), text = z.string(), opt = text.nullish(), num = z.number(), count = z.number().int(), numOpt = num.nullish();

export const itemTypes = [["Seed", "Giống"], ["Material", "Vật tư"], ["Other", "Khác"]] as const;
export type ItemType = (typeof itemTypes)[number][0];
export const typeLabel = (value: string | null | undefined) => itemTypes.find(([key]) => key === value)?.[1] ?? "Khác";
export const IN_USE = 101, DISCONTINUED = 102;

export const unitView = z.object({ id, unitId: id, name: text, factor: num, code: text, isBase: z.boolean(), isUsed: z.boolean().nullish() });
export const itemRow = z.object({
  id, code: text, name: text, group: text, itemGroupId: id.nullish(), itemGroupName: opt, unit: text, units: z.array(unitView), description: opt, notes: opt, photoUrl: opt,
  // "Loại hàu bán ra" of a seed item (the product its oysters are sold as); empty until set, and always empty for Material/Other.
  productId: id.nullish(), productName: opt, product: z.object({ id, code: opt, name: text }).nullish(),
  // The seed is on a Completed receipt, a nursery batch or a seeding record: its product can no longer change. Only the detail answer carries it.
  productLocked: z.boolean().nullish(),
  // "Thời gian trưởng thành" of a seed item: days from seeding until the oysters can be harvested.
  maturityDays: count.nullish(),
  // "VAT mua vào": always KCT for a seed. The rate of the catalogue (id, name, percent; null percent = KCT); an API without the catalogue sends the old code in `purchaseVatRate`, and one without either sends none (shown as "—").
  purchaseVatRateId: z.string().nullish().catch(null), purchaseVatRateName: opt, purchaseVatPercent: numOpt.catch(null), purchaseVatRate: legacyVatField,
  minQuantity: numOpt, maxQuantity: numOpt, costPrice: numOpt, lastPurchasePrice: numOpt, onHand: num, stockValue: num, isUsed: z.boolean().nullish(),
  statusId: count, status: text, createdAt: text, createdBy: opt, rowVersion: text,
});
export const itemPage = z.object({ items: z.array(itemRow), page: count, pageSize: count, total: count, summary: z.object({ stockValue: num }).nullish() });
export const itemView = itemRow.extend({ photos: z.array(z.object({ id, url: text })).nullish(), hasMovements: z.boolean().nullish(), openingQuantity: numOpt });
export const itemList = z.array(itemRow);
export const importResult = z.object({ imported: count, errors: z.array(z.object({ row: count, fields: z.array(text), message: text })) });
export const nextCode = z.object({ code: text });
export const purchaseVatUpdated = z.object({ updated: count });
/**
 * GET /api/products relayed by the input-items BFF (the Owner's item form): tolerant of the shape (bare array or `items`) and of the "in use" flag
 * (`inUse`, or `statusId` 101; a product with neither is kept). Keeps the products in use, sorted by name: the choices of "Loại hàu bán ra".
 */
const rawProduct = z.object({ id, code: opt, name: text.min(1), statusId: numOpt, inUse: z.boolean().nullish() });
export const productList = z.union([z.array(rawProduct), z.object({ items: z.array(rawProduct) })]);
export type ProductOption = { id: string; code?: string; name: string };
export const productsInUse = productList.transform((value): ProductOption[] => (Array.isArray(value) ? value : value.items)
  .filter((row) => row.inUse ?? (row.statusId == null || row.statusId === IN_USE)).map((row) => ({ id: row.id, ...(row.code ? { code: row.code } : {}), name: row.name })).sort((a, b) => a.name.localeCompare(b.name, "vi")));
export const removedItem = z.object({ disposalId: id.nullish(), disposalCode: opt, disposedQuantity: numOpt });
export const removed = z.object({ done: z.literal(true) });

export const inputUnit = z.object({ id, name: text, itemCount: count, isUsed: z.boolean().nullish(), rowVersion: text });
/** `itemCount` of a parent group includes the items of its child groups; `parentId` is empty for a top-level group (two levels at most). */
export const inputGroup = z.object({ id, name: text, sortOrder: count, itemCount: count, rowVersion: text, parentId: id.nullish() });
export const settings = z.object({ costMethod: z.enum(["Fixed", "Average"]), allowNegativeQuantity: z.boolean(), rowVersion: text });
export const issueType = z.object({ id, name: text, isSystem: z.boolean(), rowVersion: text });

export const movementKinds = ["Opening", "Receipt", "PurchaseReturn", "Issue", "Disposal", "CostAdjustment", "Reversal"] as const;
export const movement = z.object({
  id, sequence: count.nullish(), kind: text, documentId: id.nullish(), documentCode: opt, occurredAt: text, quantity: num, balanceAfter: numOpt, unitCost: numOpt, transactionPrice: numOpt,
  // A cost update row (no quantity) carries the cost before it; the new cost is `unitCost`.
  previousUnitCost: numOpt.optional(),
  partyName: opt, seedLotLineId: id.nullish(), seedLotCode: opt, reversesMovementId: id.nullish(),
  // Issues posted by a farming record (11/11/2026): which record, so the movement can link back to it. All optional.
  sourceKind: z.enum(["Seeding", "MaterialUsage"]).nullish().catch(undefined), sourceRecordId: id.nullish().catch(undefined), cycleId: id.nullish().catch(undefined), raftId: id.nullish().catch(undefined), zoneId: id.nullish().catch(undefined),
});
export const movementPage = z.object({ items: z.array(movement), page: count, pageSize: count, total: count, unit: opt });
export const seedLots = z.object({
  lots: z.array(z.object({ seedLotLineId: id, code: text, receiptId: id.nullish(), receiptCode: opt, receivedAt: opt, supplierName: opt, supplierLotCode: opt, receivedQuantity: num, onHand: num })),
  unlottedQuantity: num, suggestedLotId: id.nullish(), unit: opt,
});

export const priceSetup = z.object({
  receiptId: id, receiptCode: text,
  lines: z.array(z.object({ itemId: id, itemCode: text, itemName: text, unit: text, receiptPrice: numOpt, costPrice: numOpt, lastPurchasePrice: numOpt })),
});

export const ISSUE = { draft: 3801, completed: 3802, cancelled: 3803 } as const;
export const issueStatusLabel: Record<number, string> = { 3801: "Phiếu tạm", 3802: "Hoàn thành", 3803: "Đã hủy" };
export type IssueKind = "Use" | "Disposal";
export const issueLine = z.object({
  id, lineNumber: count, itemId: id, itemCode: text, itemName: text, group: opt, itemUnitId: id.nullish(), unit: text, unitFactor: num, quantity: num, baseQuantity: numOpt, baseUnit: opt,
  seedLotLineId: id.nullish(), seedLotCode: opt, unitCost: numOpt, value: numOpt, note: opt,
});
const issueHead = {
  id, kind: z.enum(["Use", "Disposal"]), code: text, statusId: count, status: text, issuedAt: text, zoneId: id.nullish(), zoneCode: opt, raftId: id.nullish(), raftCode: opt,
  issueTypeId: id.nullish(), issueTypeName: opt, receiverEmployeeId: id.nullish(), receiverName: opt, reason: opt, notes: opt, totalValue: num, createdAt: text, createdBy: opt,
  completedAt: opt, cancelledAt: opt, cancelReason: opt, rowVersion: text,
};
export const issueRow = z.object(issueHead);
export const issueView = z.object({ ...issueHead, lines: z.array(issueLine) });
export const issuePage = z.object({ items: z.array(issueRow), page: count, pageSize: count, total: count, summary: z.object({ totalValue: num }).nullish() });
export const receivers = z.array(z.object({ id, fullName: text }));

export type UnitView = z.infer<typeof unitView>;
export type ItemRow = z.infer<typeof itemRow>;
export type ItemPage = z.infer<typeof itemPage>;
export type ItemView = z.infer<typeof itemView>;
export type ImportResult = z.infer<typeof importResult>;
export type InputUnit = z.infer<typeof inputUnit>;
export type InputGroup = z.infer<typeof inputGroup>;
export type InventorySettings = z.infer<typeof settings>;
export type IssueType = z.infer<typeof issueType>;
export type Movement = z.infer<typeof movement>;
export type MovementPage = z.infer<typeof movementPage>;
export type SeedLots = z.infer<typeof seedLots>;
export type PriceSetup = z.infer<typeof priceSetup>;
export type IssueLine = z.infer<typeof issueLine>;
export type IssueRow = z.infer<typeof issueRow>;
export type IssueView = z.infer<typeof issueView>;
export type IssuePage = z.infer<typeof issuePage>;

/** What a failed call may tell on top of its message code (the BFF passes on only this allow-listed part of the problem). */
export const problemExtras = z.object({
  field: z.string().max(60).optional(), fields: z.array(z.string().max(60)).max(20).optional(), existingId: id.optional(),
  references: z.array(z.object({ name: z.string().max(100), count })).max(20).optional(),
  message: z.string().max(1000).optional(), itemId: id.optional(), seedLotLineId: id.nullish(), balanceAfter: num.optional(),
  /** The order and the weighing sheet a refusal names (PLAN_ORDER_INVOICED: the order cannot leave the plan while its sheet is invoiced). */
  orderCode: z.string().regex(/^[A-Za-z0-9\-_/.]{1,40}$/).optional().catch(undefined), sheetCode: z.string().regex(/^[A-Za-z0-9\-_/.]{1,60}$/).optional().catch(undefined),
  /** The reason of a 409 MSG-GEN-09 (e.g. PLAN_SHORT_OF_PEOPLE), the employees of a 409 MSG-LABOR-06 and the work-day plans still short of people. */
  reasonCode: z.string().max(60).optional(), employeeIds: z.array(id).max(200).optional(),
  /** The values the API's sentence is built from (employee_name, raft_code, date, ...), for the screens that word the sentence in Vietnamese themselves. */
  parameters: z.record(z.string().max(60), z.union([z.string().max(300), z.number(), z.boolean(), z.null(), z.array(z.string().max(60)).max(50)])).optional().catch(undefined),
  /** The work-day plans a refusal names: not locked (PLAN_NOT_LOCKED) or short of people (CONFIRM_SHORT of a KHT). A malformed field is dropped, never a failure. */
  plans: z.array(z.object({
    planId: id.nullish().catch(undefined), code: z.string().max(60).nullish().catch(undefined), planCode: z.string().max(60).nullish().catch(undefined), raftCode: z.string().max(60).nullish().catch(undefined),
    required: count.nullish().catch(undefined), present: count.nullish().catch(undefined), missing: count.nullish().catch(undefined),
  })).max(100).optional().catch(undefined),
  /** 409 CONFIRM_SHORT of "Chốt lịch": the plan is short of people (missing = required - present). A malformed value is dropped, never a failure. */
  missing: count.nullish().catch(undefined), required: count.nullish().catch(undefined), present: count.nullish().catch(undefined), workDayPlanId: id.nullish().catch(undefined),
  /** 409 PLAN_NOT_LOCKED of a check-in: the plan that must be locked first. */
  planId: id.nullish().catch(undefined), planCode: z.string().max(30).nullish().catch(undefined),
});
export type Problem = z.infer<typeof problemExtras>;

/** Names a field in the backend's words for the one-line error of a form. */
export const fieldNames: Record<string, string> = {
  Code: "Mã", Name: "Tên", Group: "Loại hàng", "Item group": "Nhóm hàng", Unit: "Đơn vị tính", Units: "Đơn vị tính", "Unit code": "Mã đơn vị", Photos: "Ảnh",
  "Min quantity": "Định mức tối thiểu", "Max quantity": "Định mức tối đa", "Cost price": "Giá vốn", "Opening quantity": "Còn lại ban đầu", Description: "Mô tả", Notes: "Ghi chú",
  Zone: "Vùng", Raft: "Bè", "Issue type": "Loại xuất", Receiver: "Người nhận", "Issued at": "Thời gian", Reason: "Lý do", Lines: "Hàng xuất", "Disposal fields": "Vùng, bè, loại xuất, người nhận",
  Ids: "Thứ tự", Parent: "Nhóm cha", "Purchase VAT rate": "VAT mua vào", "Item ids": "Vật tư",
  "Unit price": "Giá bán", Category: "Nhóm sản phẩm", "Min kg": "Định mức tối thiểu", "Max kg": "Định mức tối đa", Factor: "Quy đổi", "Disposed at": "Thời gian",
  "Product lines": "Sản phẩm thu hoạch", Product: "Loại hàu bán ra", Kind: "Loại phiếu", "Seed lot": "Lô giống",
  Advance: "Khách thanh toán", "Advance amount": "Số tiền khách thanh toán", "Advance method": "Phương thức thanh toán", "Cash account": "Tài khoản nhận", "Bank reference": "Mã giao dịch ngân hàng",
  "Purchase request": "Yêu cầu mua", "Received by": "Người nhận đặt", Customer: "Khách hàng", Source: "Nguồn đặt", "Pickup at": "Hẹn lấy hàng", "Ordered at": "Thời gian", Discount: "Giảm giá",
  "VAT rate": "Thuế GTGT bán ra", "Account number": "Số tài khoản", replacementId: "Mức thuế mới",
};
