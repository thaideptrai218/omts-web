import { returnPreview, returnSaved, returnView } from "./return-contracts";

export const ids = {
  ret: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b01", invoice: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b02", order: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b03", customer: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b04",
  lotA: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b05", lotB: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b06", lineA: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b07", lineB: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b08",
  user: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b09", zone: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0a", claim: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0b", buyer: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0c",
  productA: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0d", productB: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0e", unitCage: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0f", unitKg: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b10",
};

/** A recorded return of two lines, one back for sale and one thrown away, whose 4.250.000 d was shared 1.000.000 off the debt and 3.250.000 paid back with a voucher. */
export const view = (patch: Record<string, unknown> = {}) => returnView.parse({
  id: ids.ret, code: "TL000001", invoiceId: ids.invoice, invoiceCode: "HD000123", returnDate: "2026-11-17", recordedAt: "2026-11-17T10:30:00+07:00", reason: "Hàu chết nhiều", value: 4_250_000, statusId: 4101, status: "Recorded",
  recordedBy: { id: ids.user, name: "Chủ HTX" }, cancelledAt: null, cancelReason: null, rowVersion: "AAA1", salesOrder: { id: ids.order, code: "DH000010" }, customer: { id: ids.customer, code: "KH000004", name: "Trần Văn Lái" },
  zoneCode: "V01", backForSaleKg: 30, discardedKg: 20, canCancel: true, debtPart: 1_000_000, refundPart: 3_250_000, voucherId: ids.user, voucherCode: "PT000321", qualityClaim: { id: ids.claim, code: "KN000001" },
  lines: [
    { invoiceLineId: ids.lineA, lineNumber: 1, productName: "Hàu sữa", productCode: "SP1", harvestLotId: ids.lotA, lotCode: "LTH000007", returnedKg: 30, outcome: "BackForSale", discardedKg: 0 },
    { invoiceLineId: ids.lineB, lineNumber: 2, productName: "Hàu Pacific", productCode: "SP2", harvestLotId: ids.lotB, lotCode: "LTH000008", returnedKg: 20, outcome: "ThrownAway", discardedKg: 20 },
  ],
  lots: [{ harvestLotId: ids.lotA, lotCode: "LTH000007", remainingKg: 12, remainingAfterCancelKg: -18 }], ...patch,
});

/** What the editor reads before the save: two lines of one invoice with a customer who owes 1.000.000, and one accepted claim that offered the return. */
export const preview = (patch: Record<string, unknown> = {}) => returnPreview.parse({
  invoiceId: ids.invoice, invoiceCode: "HD000123", rowVersion: "INV1", requiresCustomer: false, customer: { id: ids.customer, name: "Trần Văn Lái", phoneNumber: "0901234567", code: "KH000004" }, value: 4_250_000,
  lines: [
    { invoiceLineId: ids.lineA, lineNumber: 1, productName: "Hàu sữa", harvestLotId: ids.lotA, lotCode: "LTH000007", lotStatusId: 2903, lotStatus: "Closed", kg: 30, unitPrice: 85_000, amount: 2_550_000 },
    { invoiceLineId: ids.lineB, lineNumber: 2, productName: "Hàu Pacific", harvestLotId: ids.lotB, lotCode: "LTH000008", lotStatusId: 2901, lotStatus: "Open", kg: 20, unitPrice: 85_000, amount: 1_700_000 },
  ],
  qualityClaims: [{ id: ids.claim, code: "KN000001", statusId: 3703, status: "Accepted", offer: "ReturnAllGoods" }],
  customerDebt: 1_000_000, debtAfter: 0, owedBackAfter: 0, ownerMustAgree: false, debtPart: 1_000_000, refundPart: 3_250_000, defaultOutcome: "ThrownAway", ...patch,
});
export const saved = (patch: Record<string, unknown> = {}) => returnSaved.parse({ return: view(), debtAfter: 0, owedBack: 0, message: "ok", messageCode: "MSG-GEN-05", ...patch });

/** The lines of the invoice as the invoice screen reads them: the first product sold in cages (50 cages for 30 kg), the second in kg. */
export const invoiceLines = (base: Record<string, unknown>) => [
  { ...base, id: ids.lineA, lineNumber: 1, productId: ids.productA, productName: "Hàu sữa", harvestLotId: ids.lotA, lotCode: "LTH000007", kg: 30, unitPrice: 51_000, amount: 2_550_000, unit: { id: ids.unitCage, code: "long", name: "lồng", factor: 0.6 }, quantity: 50 },
  { ...base, id: ids.lineB, lineNumber: 2, productId: ids.productB, productName: "Hàu Pacific", harvestLotId: ids.lotB, lotCode: "LTH000008", kg: 20, unitPrice: 85_000, amount: 1_700_000, unit: { id: ids.unitKg, code: "kg", name: "kg", factor: 1 }, quantity: 20 },
];
