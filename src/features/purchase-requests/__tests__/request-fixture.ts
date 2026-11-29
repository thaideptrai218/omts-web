import type { PurchaseRequest } from "@/features/operations/new-module-contracts";

export const requestId = "529ec3ce-af8f-42f7-a08f-4bab36ba7e62", orderId = "529ec3ce-af8f-42f7-a08f-4bab36ba7e70", planId = "529ec3ce-af8f-42f7-a08f-4bab36ba7e71";
/** A request as the API shows it to the Owner: waiting for the cooperative, 12 cages at 50.000 đ/kg, with the draft order made with it. */
export const request = (patch: Partial<PurchaseRequest> = {}): PurchaseRequest => ({
  id: requestId, code: "YC000012", customer: { id: requestId, name: "Thương lái An", phoneNumber: "0900000001", currentDebt: 0, code: "KH000007" }, productId: requestId, productName: "Hàu sữa",
  requestedCages: 12, pickupDate: "2999-12-12", note: "Giao sáng", sentAt: "2026-11-29T08:15:00+07:00", statusId: 3201, status: "Awaiting response", fulfilled: false, response: null,
  cancelReason: null, cancelledAt: null, sendings: [], rowVersion: "AAAA", salesOrderId: orderId, salesOrderCode: "DH000031",
  pricePerKg: 50000, agreedCages: 12, agreedPricePerKg: 50000, agreedPickupDate: "2999-12-12", estimate: { kgPerCage: 25, kg: 300, amount: 15000000 },
  proposal: null, counter: null, workPlan: null, placedByCooperative: false, canCancel: false, ...patch,
});
/** The detail of a harvest plan (KHT) with the work day plan of its one line; `status` is that of the line. */
export const harvestPlan = (status: "Staffing" | "Ready", patch: Record<string, unknown> = {}) => ({
  id: planId, code: "KHT000005", statusId: 4201, status: "Draft", zones: [], plannedAt: "2999-12-12T06:00:00+07:00", note: null, createdBy: null, assignedAt: null, assignedBy: null, completedAt: null,
  cancelledAt: null, cancelledBy: null, cancelReason: null, orders: [], progress: { lines: 1, linesDone: 0, lanes: 0, lanesHarvested: 0, lanesSkipped: 0 }, allowedActions: [], createdAt: "2026-11-29T08:00:00+07:00", rowVersion: "v1",
  lines: [{ id: requestId, lineNumber: 1, raftId: requestId, raftCode: "B01", zone: { id: requestId, code: "V1", name: "Vùng 1" }, expectedProduct: null, expectedCageCount: 12, note: null, state: "Open", lot: null, lanes: [], canHarvest: false, locked: false,
    workPlan: { id: requestId, code: "KN000009", status, requiredPeople: 5, present: status === "Ready" ? 5 : 2, missing: status === "Ready" ? 0 : 3, full: status === "Ready", responsible: { id: requestId, name: "Chủ HTX" } } }],
  staffing: { requiredPeople: 5, confirmed: status === "Ready" ? 5 : 2, invited: 0, missing: status === "Ready" ? 0 : 3, ready: status === "Ready" }, ...patch,
});
