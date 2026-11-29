import { describe, expect, it } from "vitest";
import { notificationSchema } from "@/features/inbox-api/contracts";
import { parseInboxItem } from "./inbox-wire";

const wire = (over: Record<string, unknown>) => ({ id: "00000000-0000-4000-8000-000000000001", type: "CUSTOMER_PAYMENT_TRANSACTION", title: "Customer payment transaction", body: "Lan recorded payment PT000005 of 1,000,000 VND from Binh.",
  messageCode: "MSG-DEBT-03", messageParams: { user_name: "Lan", transaction_kind: "Payment", payment_code: "PT000005", amount: 1000000, customer_name: "Bình", debt_amount: 0 }, mandatory: true,
  relatedRecordType: "CustomerPayment", relatedRecordId: "00000000-0000-4000-8000-000000000009", relatedRecordCode: "PT000005", createdAt: "2026-11-30T01:00:00+00:00", readAt: null, ...over });

describe("inbox wire", () => {
  it("words a customer payment in Vietnamese with the voucher code as a reference, and passes the client schema", () => {
    const item = parseInboxItem(wire({}))!;
    expect(item.title).toBe("Khách đã thanh toán");
    expect(item.body).toContain("PT000005");
    expect(item.body).not.toContain("recorded");
    expect(item).toMatchObject({ relatedRecordType: "CustomerPayment", relatedRecordCode: "PT000005", canOpenRecord: false, references: [{ kind: "customerPayment", code: "PT000005", action: "Mở phiếu thu" }] });
    expect(notificationSchema.safeParse(item).success).toBe(true);
  });
  it("lets the backend open the records that have a quick view, and only with an id", () => {
    expect(parseInboxItem(wire({ type: "PURCHASE_RECEIPT_COMPLETED", relatedRecordType: "PurchaseReceipt", messageCode: null, messageParams: null }))).toMatchObject({ canOpenRecord: true });
    expect(parseInboxItem(wire({ type: "PURCHASE_RECEIPT_COMPLETED", relatedRecordType: "PurchaseReceipt", relatedRecordId: null, messageCode: null, messageParams: null }))).toMatchObject({ canOpenRecord: false });
    expect(parseInboxItem(wire({ type: "ZONE_LICENSE_EXPIRY", relatedRecordType: "ZoneLicense" }))).toMatchObject({ canOpenRecord: true });
  });
  it("keeps the type's own title when a newer backend sends parameters this client cannot read", () => {
    expect(parseInboxItem(wire({ messageParams: { something: "new" } }))).toMatchObject({ title: "Thanh toán của khách" });
    expect(parseInboxItem(wire({ type: "FUTURE_TYPE", messageCode: "MSG-FUTURE-01", messageParams: {} }))).toMatchObject({ title: "Thông báo mới" });
  });
});
