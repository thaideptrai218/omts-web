import { describe, expect, it } from "vitest";
import { entryNote, entryStatus, showsRunningDebt } from "./debt-entry-view";

const entry = { cancelled: false, pending: false, reservedForOrder: false, salesOrderCode: null, awaitingConfirmation: false };

describe("debt tab row state", () => {
  it("says Hoàn thành for a row that stands, with its note kept apart", () => {
    expect(entryStatus(entry)).toEqual({ label: "Hoàn thành", tone: "done" });
    expect(entryNote({ note: " thu nợ tiền mặt ", cancelReason: null, cancelled: false })).toBe("thu nợ tiền mặt");
  });

  it("names Chờ xác nhận, Chờ chuyển khoản, an order's held advance and Đã hủy", () => {
    expect(entryStatus({ ...entry, awaitingConfirmation: true }).label).toBe("Chờ xác nhận");
    expect(entryStatus({ ...entry, pending: true }).label).toBe("Chờ chuyển khoản");
    expect(entryStatus({ ...entry, reservedForOrder: true, salesOrderCode: "DH000009" }).label).toBe("Giữ riêng cho DH000009");
    expect(entryStatus({ ...entry, cancelled: true, awaitingConfirmation: true })).toEqual({ label: "Đã hủy", tone: "off" });
  });

  it("shows the reason of a cancelled row when it has no note, and no running debt for a row that counts nothing", () => {
    expect(entryNote({ note: null, cancelReason: "Nhầm khách", cancelled: true })).toBe("Nhầm khách");
    expect(entryNote({ note: null, cancelReason: "Nhầm khách", cancelled: false })).toBeNull();
    expect(showsRunningDebt(entry)).toBe(true);
    expect(showsRunningDebt({ cancelled: true, pending: false })).toBe(false);
    expect(showsRunningDebt({ cancelled: false, pending: true })).toBe(false);
  });
});
