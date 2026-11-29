import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { claimUpload } from "./claim-upload-plan";
import { claimReportsPlan, qualityClaimsPlan } from "./quality-claims-plan";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const q = (s = "") => new URLSearchParams(s);
const version = "AAAAAAAAB9E=";

describe("kế hoạch BFF báo vấn đề chất lượng của thương lái", () => {
  it("đọc danh sách của tôi, một báo cáo và ảnh đúng đường dẫn /api/me", () => {
    expect(claimReportsPlan("GET", q("action=mine"))).toMatchObject({ area: "claim-reports", path: "/api/me/quality-claims?page=1&pageSize=20", permission: "Mine" });
    expect(claimReportsPlan("GET", q("action=mine&page=2&pageSize=50"))?.path).toBe("/api/me/quality-claims?page=2&pageSize=50");
    expect(claimReportsPlan("GET", q(`action=mine-detail&id=${id(1)}`))).toMatchObject({ path: `/api/me/quality-claims/${id(1)}`, expectedId: id(1) });
    expect(claimReportsPlan("GET", q(`action=photo&id=${id(1)}&index=2`))).toMatchObject({ path: `/api/me/quality-claims/${id(1)}`, file: "photo", index: 2 });
  });
  it("từ chối tham số lạ, trùng khóa, ảnh ngoài 0-9, mã sai và mọi ghi JSON", () => {
    expect(claimReportsPlan("GET", q("action=mine&v=1"))).toBeUndefined();
    expect(claimReportsPlan("GET", q("action=mine&page=1&page=2"))).toBeUndefined();
    expect(claimReportsPlan("GET", q("action=mine&pageSize=500"))).toBeUndefined();
    expect(claimReportsPlan("GET", q(`action=photo&id=${id(1)}&index=10`))).toBeUndefined();
    expect(claimReportsPlan("GET", q("action=mine-detail&id=abc"))).toBeUndefined();
    expect(claimReportsPlan("GET", q("action=mine-detail"))).toBeUndefined();
    expect(claimReportsPlan("POST", q(), { action: "submit", id: id(1), body: {} })).toBeUndefined();
  });
});

describe("kế hoạch BFF gửi báo cáo (multipart)", () => {
  it("trỏ tới hóa đơn của thương lái với 1-10 ảnh và quyền Submit", () => {
    const upload = claimUpload("claim-submit", id(7));
    expect(upload?.plan).toMatchObject({ area: "claim-reports", method: "POST", path: `/api/me/sales-invoices/${id(7)}/quality-claims`, permission: "Submit" });
    expect([upload?.minPhotos, upload?.maxPhotos, upload?.fileField]).toEqual([1, 10, "photos"]);
    expect(upload?.validator.safeParse({ description: "  Hàu bị chết  " })).toMatchObject({ success: true, data: { description: "Hàu bị chết" } });
    expect(upload?.validator.safeParse({ description: "   " }).success).toBe(false);
    expect(upload?.validator.safeParse({ description: "a".repeat(2001) }).success).toBe(false);
    expect(upload?.validator.safeParse({ description: "ok", extra: 1 }).success).toBe(false);
  });
  it("bỏ qua hành động lạ hoặc mã hóa đơn sai", () => {
    expect(claimUpload("other", id(7))).toBeUndefined();
    expect(claimUpload("claim-submit", "not-a-guid")).toBeUndefined();
  });
});

describe("kế hoạch BFF khiếu nại chất lượng của Chủ HTX", () => {
  it("danh sách có lọc trạng thái, chi tiết và ảnh dùng quyền View", () => {
    expect(qualityClaimsPlan("GET", q("action=list"))).toMatchObject({ area: "quality-claims", path: "/api/quality-claims?page=1&pageSize=20", permission: "View" });
    expect(qualityClaimsPlan("GET", q("action=list&statusId=3701&page=3&pageSize=100"))?.path).toBe("/api/quality-claims?page=3&pageSize=100&statusId=3701");
    expect(qualityClaimsPlan("GET", q(`action=detail&id=${id(2)}`))).toMatchObject({ path: `/api/quality-claims/${id(2)}`, expectedId: id(2) });
    expect(qualityClaimsPlan("GET", q(`action=photo&id=${id(2)}&index=0`))).toMatchObject({ file: "photo", index: 0, permission: "View" });
  });
  it("từ chối trạng thái lạ, pageSize > 100, trạng thái kèm chi tiết", () => {
    expect(qualityClaimsPlan("GET", q("action=list&statusId=9999"))).toBeUndefined();
    expect(qualityClaimsPlan("GET", q("action=list&pageSize=101"))).toBeUndefined();
    expect(qualityClaimsPlan("GET", q(`action=detail&id=${id(2)}&statusId=3701`))).toBeUndefined();
    expect(qualityClaimsPlan("GET", q(`action=list&id=${id(2)}`))).toBeUndefined();
  });
  it("chấp nhận cần đề nghị hợp lệ và rowVersion; ghi chú không bắt buộc, quyền Respond", () => {
    const plan = qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "ReturnAllGoods", note: null, rowVersion: version } });
    expect(plan).toMatchObject({ method: "POST", permission: "Respond", path: `/api/quality-claims/${id(2)}/accept`, expectedId: id(2) });
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "PriceCutWholeInvoice", note: "Giảm 10%", priceCutAmount: 500_000, rowVersion: version } })).toBeDefined();
    // A price cut needs its amount (whole dong, above 0) and a return takes none.
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "PriceCutWholeInvoice", note: null, rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "PriceCutWholeInvoice", note: null, priceCutAmount: 0, rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "PriceCutWholeInvoice", note: null, priceCutAmount: 1000.5, rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "ReturnAllGoods", note: null, priceCutAmount: 1000, rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "Refund", note: null, rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "ReturnAllGoods", note: null } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "accept", id: id(2), body: { offer: "ReturnAllGoods", note: "x".repeat(1001), rowVersion: version } })).toBeUndefined();
  });
  it("từ chối bắt buộc có lý do; không nhận hành động lạ hay query kèm theo", () => {
    expect(qualityClaimsPlan("POST", q(), { action: "reject", id: id(2), body: { note: "Ảnh không rõ", rowVersion: version } })?.path).toBe(`/api/quality-claims/${id(2)}/reject`);
    expect(qualityClaimsPlan("POST", q(), { action: "reject", id: id(2), body: { note: "  ", rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "reject", body: { note: "x", rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "delete", id: id(2), body: {} })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q("x=1"), { action: "reject", id: id(2), body: { note: "x", rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("PUT", q(), {})).toBeUndefined();
  });
});

describe("claim list counts and price adjustments", () => {
  it("reads the counts for the badge and every status of the list", () => {
    expect(qualityClaimsPlan("GET", q("action=counts"))).toMatchObject({ path: "/api/quality-claims/counts", permission: "View" });
    expect(qualityClaimsPlan("GET", q("action=counts&page=2"))).toBeUndefined();
    for (const status of ["3701", "3702", "3703", "3704", "3705", "3706"]) expect(qualityClaimsPlan("GET", q(`action=list&statusId=${status}`))?.path).toContain(`statusId=${status}`);
    const counts = { total: 14, awaitingResponse: 3, offerMade: 1, accepted: 2, resolved: 6, offerDeclined: 1, rejected: 1 };
    expect(qualityClaimsPlan("GET", q("action=counts"))!.schema.safeParse(counts).success).toBe(true);
    const row = { id: id(1), code: "KN000001", sentAt: "2026-11-08T03:15:00+00:00", statusId: 3706, status: "Resolved", description: "x", photoCount: 1, offer: "PriceCutWholeInvoice", offerAmount: 500_000,
      invoice: { id: id(2), code: "HD000001", salesOrderId: id(3), salesOrderCode: "DH000001" }, customer: null };
    expect(qualityClaimsPlan("GET", q("action=list"))!.schema.safeParse({ items: [row], page: 1, pageSize: 20, total: 1, message: null, messageCode: null, counts }).success).toBe(true);
  });
  it("previews a price adjustment of a claim for the Owner, with an optional amount", () => {
    expect(qualityClaimsPlan("GET", q(`action=adjustment-preview&claimId=${id(2)}`))).toMatchObject({ permission: "Respond", path: `/api/sales-price-adjustments/preview?claimId=${id(2)}` });
    expect(qualityClaimsPlan("GET", q(`action=adjustment-preview&claimId=${id(2)}&amount=500000`))?.path).toBe(`/api/sales-price-adjustments/preview?claimId=${id(2)}&amount=500000`);
    expect(qualityClaimsPlan("GET", q("action=adjustment-preview"))).toBeUndefined();
    expect(qualityClaimsPlan("GET", q(`action=adjustment-preview&claimId=${id(2)}&amount=-5`))).toBeUndefined();
    expect(qualityClaimsPlan("GET", q(`action=adjustment-preview&claimId=${id(2)}&id=${id(3)}`))).toBeUndefined();
    expect(qualityClaimsPlan("GET", q(`action=list&claimId=${id(2)}`))).toBeUndefined();
  });
  it("reads one price adjustment as a viewer of the claims", () => {
    expect(qualityClaimsPlan("GET", q(`action=adjustment&id=${id(4)}`))).toMatchObject({ permission: "View", path: `/api/sales-price-adjustments/${id(4)}`, expectedId: id(4) });
    expect(qualityClaimsPlan("GET", q("action=adjustment"))).toBeUndefined();
  });
  it("saves a price adjustment from a claim: Owner only, a reason, the claim row version and how the refund is paid", () => {
    const body = { claimId: id(2), reason: "Đã đồng ý giảm giá", rowVersion: version, refund: { method: "OtherTransfer", bankReference: "FT2611" } };
    expect(qualityClaimsPlan("POST", q(), { action: "adjust", body })).toMatchObject({ method: "POST", permission: "Respond", path: "/api/sales-price-adjustments", body });
    expect(qualityClaimsPlan("POST", q(), { action: "adjust", body: { ...body, refund: { method: "Cash" } } })).toBeDefined();
    expect(qualityClaimsPlan("POST", q(), { action: "adjust", body: { claimId: id(2), reason: "x", rowVersion: version } })).toBeDefined();
    for (const bad of [{ ...body, reason: " " }, { ...body, rowVersion: undefined }, { ...body, amount: 1 }, { ...body, refund: { method: "Card" } }, { ...body, refund: { method: "Cash", extra: 1 } }, { ...body, refund: { method: "OtherTransfer", bankReference: "x".repeat(101) } }]) {
      expect(qualityClaimsPlan("POST", q(), { action: "adjust", body: bad })).toBeUndefined();
    }
    expect(qualityClaimsPlan("POST", q(), { action: "adjust", id: id(2), body })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "adjust", body })!.schema.safeParse({ adjustment: { id: id(4), code: "GG000001", claimId: id(2), claimCode: "KN000001", invoiceId: id(5), invoiceCode: "HD000001", salesOrder: null,
      customer: { id: id(6), code: "KH000001", name: "Anh Tùng" }, zoneCode: "KV01", adjustmentDate: "2026-11-30", reason: "x", amount: 500_000, debtPart: 200_000, refundPart: 300_000, voucherId: id(7), voucherCode: "PT000321",
      invoiceTotal: 9_000_000, cancelled: false, cancelledAt: null, cancelReason: null, canCancel: true, rowVersion: "AAA" }, debtAfter: 0, owedBack: 0, message: "ok", messageCode: "MSG-GEN-05" }).success).toBe(true);
  });
  it("cancels a price adjustment by its id with a reason and the row version", () => {
    expect(qualityClaimsPlan("POST", q(), { action: "adjustment-cancel", id: id(4), body: { reason: "Nhập nhầm", rowVersion: version } })).toMatchObject({ permission: "Respond", path: `/api/sales-price-adjustments/${id(4)}/cancel`, expectedId: id(4) });
    expect(qualityClaimsPlan("POST", q(), { action: "adjustment-cancel", body: { reason: "x", rowVersion: version } })).toBeUndefined();
    expect(qualityClaimsPlan("POST", q(), { action: "adjustment-cancel", id: id(4), body: { reason: "", rowVersion: version } })).toBeUndefined();
  });
  it("reads the lot and raft of an invoice line and the resolution of a claim", () => {
    const claim = { id: id(1), code: "KN000001", sentAt: "2026-11-08T03:15:00+00:00", statusId: 3706, status: "Resolved", description: "x", photos: [], offer: "PriceCutWholeInvoice", offerAmount: 500_000, response: null,
      customer: { id: id(6), name: "A", phoneNumber: null }, sendings: [], rowVersion: "AAA",
      invoice: { id: id(2), code: "HD000001", invoiceDate: "2026-11-07", zoneId: id(8), zoneName: "V1", statusId: 3501, status: "Completed", subtotal: 1, discount: 0, otherCharges: 0, priceCutTotal: 0, total: 1, salesOrderId: id(3), salesOrderCode: "DH000001",
        lines: [{ productName: "Hàu", lotCode: "KV01-B01-20261026", kg: 200, unitPrice: 30_000, amount: 6_000_000, lotId: id(9), raftId: id(10), raftCode: "B01" }], priceCuts: [] },
      resolution: { kind: "PriceAdjustment", id: id(4), code: "GG000003", amount: 500_000, debtPart: 200_000, refundPart: 300_000, voucherId: id(7), voucherCode: "PT000321", recordedAt: "2026-11-30T09:12:00+07:00" } };
    const parsed = qualityClaimsPlan("GET", q(`action=detail&id=${id(1)}`))!.schema.safeParse(claim);
    expect(parsed.success).toBe(true);
    expect((parsed.data as { resolution: { code: string } }).resolution.code).toBe("GG000003");
  });
});
