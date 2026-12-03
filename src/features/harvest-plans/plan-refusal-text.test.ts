import { expect, it } from "vitest";
import { errorText } from "./repository";

it("tells which order cannot leave the plan because its weighing sheet is invoiced", () => {
  const refused = { status: "error" as const, httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_ORDER_INVOICED", orderCode: "DH000004", sheetCode: "LTH000007-P1", field: "SalesOrderIds" } };
  expect(errorText(refused)).toBe("Đơn DH000004 đã có hóa đơn trên phiếu cân LTH000007-P1 nên chưa gỡ khỏi kế hoạch thu hoạch được. Hãy hủy hóa đơn đó trước.");
});
