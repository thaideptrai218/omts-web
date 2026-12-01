import { z } from "zod";

/**
 * The records a notification can point at: one kind per screen the user can land on. The backend names them by entity
 * (`relatedRecordType`); the message parameters name them by code. Kept free of UI imports because the BFF reads it too.
 */
export const recordKinds = [
  "salesInvoice", "salesOrder", "salesReturn", "customerPayment", "supplierPayment", "purchaseReceipt", "harvestPlan", "harvestLot",
  "raft", "zone", "nurseryBatch", "cultivationCycle", "cultivationLog", "qualityClaim", "purchaseRequest", "workDayPlan", "employeeRequest",
  "waterMeasurement", "zoneLicense", "certification", "account", "traderRequest", "employee",
] as const;
export type RecordKind = (typeof recordKinds)[number];

/** A code written in a notification text, with the kind of record it names. `action` words the button when the kind alone is not specific enough. */
export const recordReferenceSchema = z.object({ kind: z.enum(recordKinds), code: z.string().min(1).max(500), action: z.string().max(60).optional() });
export type RecordReference = z.infer<typeof recordReferenceSchema>;

const kindByRecordType: Readonly<Record<string, RecordKind>> = {
  SalesInvoice: "salesInvoice", CustomerPayment: "customerPayment", SupplierPayment: "supplierPayment", PurchaseReceipt: "purchaseReceipt",
  HarvestPlan: "harvestPlan", HarvestLot: "harvestLot", Raft: "raft", FarmingZone: "zone", NurseryBatch: "nurseryBatch", CultivationCycle: "cultivationCycle",
  CultivationLog: "cultivationLog", QualityClaim: "qualityClaim", PurchaseRequest: "purchaseRequest", WorkDayPlan: "workDayPlan", EmployeeRequest: "employeeRequest", Employee: "employee",
  WaterMeasurement: "waterMeasurement", ZoneLicense: "zoneLicense", ZoneComplianceDocument: "zoneLicense", CooperativeCertification: "certification", Account: "account",
};

/** Types whose record is not the one the row names: an Owner reviews a trader request in its list, and a trader or a login code has nothing to open. */
const kindByType: Readonly<Record<string, RecordKind | null>> = { TRADER_ACCESS_REQUESTED: "traderRequest", TRADER_ACCESS_APPROVED: null, EMPLOYEE_LOGIN_CODE: null, EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO: "employee", ZALO_ZNS_AUTH_FAILED: null };

/** The kind of record a notification opens, or undefined when it opens none. The notification type wins over the record type. */
export function recordKindOf(type: string, relatedRecordType: string | null): RecordKind | undefined {
  if (type in kindByType) return kindByType[type] ?? undefined;
  return relatedRecordType ? kindByRecordType[relatedRecordType] : undefined;
}

/**
 * Record types opened through the backend `open` call, which checks the reader's access again and returns the id the quick-view dialog
 * or the deep link needs. Everything else is reached by its code in the URL.
 */
export const openableRecordTypes = [
  "WaterMeasurement", "FarmingZone", "ZoneComplianceDocument", "ZoneLicense", "Account", "CooperativeCertification", "HarvestLot", "PurchaseReceipt", "SupplierPayment", "PurchaseRequest",
] as const;
export const canOpenRelatedRecord = (relatedRecordType: string | null, hasId: boolean) => hasId && openableRecordTypes.some((type) => type === relatedRecordType);

/** A code that is a database id, not something to show: some notices carry the id of the plan in the code field. */
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const usableRecordCode = (code: string | null | undefined) => code && !guid.test(code.trim()) ? code.trim() : undefined;
