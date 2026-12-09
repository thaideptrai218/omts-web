import { describe, expect, it } from "vitest";
import { refundProblem } from "./customer-refund-dialog";

describe("refund to a customer", () => {
  it("takes whole money up to what the cooperative owes, in cash with no collector", () => {
    expect(refundProblem(150_000, 150_000, "Cash", "", "")).toBeUndefined();
    expect(refundProblem(0, 150_000, "Cash", "", "")).toMatch(/lớn hơn 0/);
    expect(refundProblem(200_000, 150_000, "Cash", "", "")).toMatch(/không được vượt quá/);
  });
  it("needs a bank reference and an account for a transfer", () => {
    expect(refundProblem(100_000, 150_000, "OtherTransfer", " ", "bank")).toMatch(/mã giao dịch/);
    expect(refundProblem(100_000, 150_000, "OtherTransfer", "REF1", "")).toMatch(/tài khoản/);
    expect(refundProblem(100_000, 150_000, "OtherTransfer", "REF1", "bank")).toBeUndefined();
  });
});
