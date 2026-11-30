import { describe, expect, it } from "vitest";
import { notificationAction, notificationRecordLinks, recordHref, recordNoun } from "./notification-records";
import { canOpenRelatedRecord, recordKinds, recordKindOf, usableRecordCode } from "./record-kinds";

const row = (over: Partial<Parameters<typeof notificationAction>[0]> = {}) => ({ type: "SALE_COMPLETED", relatedRecordType: null, relatedRecordCode: null, canOpenRecord: false, references: [], ...over });

describe("related record types of the backend", () => {
  it.each(["WaterMeasurement", "FarmingZone", "ZoneLicense", "ZoneComplianceDocument", "CooperativeCertification", "Account", "CultivationLog", "PurchaseRequest", "CultivationCycle", "HarvestLot", "HarvestPlan",
    "NurseryBatch", "Raft", "PurchaseReceipt", "SupplierPayment", "SalesInvoice", "CustomerPayment", "QualityClaim", "WorkDayPlan", "EmployeeRequest"])("%s is a kind of record the web knows", (type) => {
    expect(recordKindOf("SOME_TYPE", type), type).toBeDefined();
  });
  it("gives every kind a name and, but for accounts, a screen", () => {
    for (const kind of recordKinds) {
      expect(recordNoun(kind).length).toBeGreaterThanOrEqual(2);
      if (kind !== "account") expect(recordHref(kind, "X1"), kind).toMatch(/^\//);
    }
  });
  it("opens only the record types the backend open call answers", () => {
    expect(canOpenRelatedRecord("PurchaseReceipt", true)).toBe(true);
    expect(canOpenRelatedRecord("ZoneLicense", true)).toBe(true);
    expect(canOpenRelatedRecord("SalesInvoice", true)).toBe(false);
    expect(canOpenRelatedRecord("PurchaseReceipt", false)).toBe(false);
  });
  it("ignores a database id used as a record code", () => {
    expect(usableRecordCode("122bb318-a72e-49aa-a8d7-a6169f889007")).toBeUndefined();
    expect(usableRecordCode(" PT000005 ")).toBe("PT000005");
  });
});

describe("the primary action of a notification", () => {
  it("opens a customer payment in the cash book by its code, named after the voucher", () => {
    expect(notificationAction(row({ type: "CUSTOMER_PAYMENT_TRANSACTION", relatedRecordType: "CustomerPayment", relatedRecordCode: "PT000005" })))
      .toEqual({ mode: "link", label: "Mở phiếu thu", href: "/operations/cash-book?code=PT000005" });
    expect(notificationAction(row({ type: "CUSTOMER_PAYMENT_TRANSACTION", relatedRecordType: "CustomerPayment", relatedRecordCode: "PT000006", references: [{ kind: "customerPayment", code: "PT000006", action: "Mở phiếu chi" }] }))?.label)
      .toBe("Mở phiếu chi");
  });
  it.each([
    ["SalesInvoice", "HD000123", "Mở hóa đơn", "/operations/sales-invoice-list?code=HD000123"],
    ["HarvestPlan", "KHT000001", "Mở kế hoạch thu hoạch", "/farming/harvest-plans?code=KHT000001"],
    ["NurseryBatch", "NU000001", "Mở đợt ươm giống", "/farming/nursery?code=NU000001"],
    ["Raft", "B1", "Mở bè nuôi", "/farming/rafts?search=B1"],
    ["CultivationCycle", "B1", "Mở chu kỳ nuôi", "/farming/rafts?search=B1&tab=cycles"],
    ["CultivationLog", "B1", "Mở nhật ký chăm sóc", "/farming/rafts?search=B1&tab=logs"],
    ["QualityClaim", "KN000001", "Mở khiếu nại chất lượng", "/operations/sales-invoice-list?claims=open&claim=KN000001"],
    ["WorkDayPlan", "KNL000003", "Mở kế hoạch ngày làm", "/work/schedule?code=KNL000003"],
    ["EmployeeRequest", null, "Mở yêu cầu của nhân viên", "/operations/workforce"],
  ])("links %s straight to its screen", (relatedRecordType, relatedRecordCode, label, href) => {
    expect(notificationAction(row({ relatedRecordType, relatedRecordCode, canOpenRecord: false }))).toEqual({ mode: "link", label, href });
  });
  it("asks the backend to open the kinds that have a quick-view dialog, and falls back to the list without an id", () => {
    const receipt = { type: "PURCHASE_RECEIPT_COMPLETED", relatedRecordType: "PurchaseReceipt", relatedRecordCode: "PN000005" };
    expect(notificationAction(row({ ...receipt, canOpenRecord: true }))).toEqual({ mode: "open", label: "Mở phiếu nhập" });
    expect(notificationAction(row({ ...receipt, canOpenRecord: false }))).toEqual({ mode: "link", label: "Mở phiếu nhập", href: "/operations/purchase-receipts?code=PN000005" });
    expect(notificationAction(row({ type: "WATER_MEASUREMENT_OVERDUE", relatedRecordType: "FarmingZone", relatedRecordCode: "KV1", canOpenRecord: true }))).toEqual({ mode: "open", label: "Ghi nhận đo nước" });
    expect(notificationAction(row({ type: "WATER_ALERT", relatedRecordType: "WaterMeasurement", canOpenRecord: true }))).toEqual({ mode: "open", label: "Xem phép đo nước" });
    expect(notificationAction(row({ type: "ZONE_LICENSE_EXPIRY", relatedRecordType: "ZoneLicense", relatedRecordCode: "GP01", canOpenRecord: true }))).toEqual({ mode: "open", label: "Xem giấy phép vùng" });
    expect(notificationAction(row({ type: "PURCHASE_REQUEST_NEW", relatedRecordType: "PurchaseRequest", canOpenRecord: true }))).toEqual({ mode: "open", label: "Trả lời yêu cầu mua" });
    expect(notificationAction(row({ type: "PURCHASE_REQUEST_NEW", relatedRecordType: "PurchaseRequest", canOpenRecord: false }))).toEqual({ mode: "link", label: "Trả lời yêu cầu mua", href: "/sales/orders?requests=open" });
  });
  it("sends a trader request to the request list and gives a code or a login notice nothing to open", () => {
    expect(notificationAction(row({ type: "TRADER_ACCESS_REQUESTED", relatedRecordType: "Account", relatedRecordCode: "binh", canOpenRecord: true }))).toEqual({ mode: "link", label: "Xem yêu cầu thương lái", href: "/trader-requests" });
    expect(notificationAction(row({ type: "TRADER_ACCESS_APPROVED", relatedRecordType: "Account", relatedRecordCode: "binh", canOpenRecord: true }))).toBeUndefined();
    expect(notificationAction(row({ type: "STAFF_ACCOUNT_LOCK_REMINDER", relatedRecordType: "Account", relatedRecordCode: "hoa", canOpenRecord: true }))).toEqual({ mode: "open", label: "Mở tài khoản" });
  });
  it("has no button for a record without a screen it can name", () => {
    expect(notificationAction(row())).toBeUndefined();
    expect(notificationAction(row({ relatedRecordType: "SomethingNew", relatedRecordCode: "X1", canOpenRecord: true }))).toBeUndefined();
    expect(notificationAction(row({ type: "WORK_PLAN_STAFF_RESPONDED", relatedRecordType: "WorkDayPlan", relatedRecordCode: "122bb318-a72e-49aa-a8d7-a6169f889007" }))).toBeUndefined();
  });
});

describe("the record codes of a notification", () => {
  it("lists the record it opens first, then the codes in the text, each once", () => {
    const links = notificationRecordLinks(row({ type: "HARVEST_LOT_RECORDED", relatedRecordType: "HarvestLot", relatedRecordCode: "LTH000001",
      references: [{ kind: "harvestLot", code: "LTH000001" }, { kind: "raft", code: "B1" }, { kind: "harvestPlan", code: "KHT000002" }] }));
    expect(links.map((link) => [link.code, link.href])).toEqual([["LTH000001", "/farming/harvest-lots?code=LTH000001"], ["B1", "/farming/rafts?search=B1"], ["KHT000002", "/farming/harvest-plans?code=KHT000002"]]);
    expect(links[0].noun).toBe("Lô thu hoạch");
  });
  it("leaves out codes with no screen and ids that are not codes", () => {
    expect(notificationRecordLinks(row({ type: "STAFF_ACCOUNT_LOCK_REMINDER", relatedRecordType: "Account", relatedRecordCode: "hoa" }))).toEqual([]);
    expect(notificationRecordLinks(row({ type: "WORK_PLAN_STAFF_RESPONDED", relatedRecordType: "WorkDayPlan", relatedRecordCode: "122bb318-a72e-49aa-a8d7-a6169f889007" }))).toEqual([]);
  });
});
