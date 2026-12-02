import { describe, expect, it } from "vitest";
import { farmingErrorText, saleRefusalText } from "./farming-error-text";
import { projectFarmingProblem } from "./farming-problem";
import { operationError } from "@/features/operations/ui";

const failed = (code: string, problem: object, httpStatus = 409) => ({ status: "error" as const, httpStatus, code, uncertain: false, problem: projectFarmingProblem(problem) });

describe("the sentences of a refused sale of a lot and of a locked cage count", () => {
  it("names the lot that waits for the trader to agree to the weighing", () => {
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "WEIGHING_NOT_AGREED", lotCode: "B02" })))
      .toBe("Lô B02 đang chờ thương lái đồng ý số cân. Nhờ thương lái xác nhận trên Zalo Mini App rồi lập lại hóa đơn.");
  });
  it("says the lot belongs to another open order, or has cages corrected since its weighing", () => {
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "LOT_FOR_ANOTHER_ORDER", lotCode: "B02" }))).toBe("Lô B02 được thu cho một đơn khác chưa hoàn tất nên chưa bán cho đơn này được. Hãy chọn lô của đơn này.");
    expect(saleRefusalText(failed("MSG-GEN-09", { reasonCode: "WEIGHING_NOT_COMPLETED", lotCode: "B02" }))).toBe("Lô B02 có lồng đã sửa sau lần cân gần nhất. Hãy hoàn tất phiếu cân lại rồi lập hóa đơn.");
  });
  it("names the lot that is not for sale any more for the sale callers only", () => {
    expect(saleRefusalText(failed("MSG-GEN-09", { lotCode: "B02" }))).toBe("Lô B02 không còn bán được. Hãy bỏ lô này và chọn lô khác.");
    // Any other screen keeps the generic wording: a lot code there means something else.
    expect(operationError(failed("MSG-GEN-09", { lotCode: "B02" }))).toBe("Trạng thái hiện tại không cho phép thao tác. Hãy đọc dữ liệu mới để đối chiếu.");
    expect(saleRefusalText(failed("MSG-GEN-09", { lotCode: "B02" }, 400))).toBeUndefined();
    expect(saleRefusalText(failed("MSG-GEN-09", { reasonCode: "OTHER", lotCode: "B02" }))).toBeUndefined();
  });
  it("says the cage count is locked, from a harvest correction and from a traceability correction alike", () => {
    const text = "Số lồng đã khóa sau khi ghi thu hoạch. Đếm nhầm thì xóa lô rồi ghi lại.";
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "CAGES_LOCKED", lotCode: "LTH000007" }))).toBe(text);
    expect(farmingErrorText(failed("MSG-GEN-09", { reasonCode: "CAGES_LOCKED" }))).toBe(text);
  });
  it("leaves any other 409 to the generic wording, and drops a malformed lot code", () => {
    expect(operationError(failed("MSG-GEN-09", {}))).toBe("Trạng thái hiện tại không cho phép thao tác. Hãy đọc dữ liệu mới để đối chiếu.");
    expect(projectFarmingProblem({ lotCode: "<b>x</b>" })).toBeUndefined();
  });
});
