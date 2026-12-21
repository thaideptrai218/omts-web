import { describe, expect, it } from "vitest";
import { farmingErrorText, saleRefusalText, sheetRefusalText } from "./farming-error-text";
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
    expect(operationError(failed("MSG-GEN-09", { lotCode: "B02" }))).toBe("Bản ghi đang ở trạng thái không cho phép việc này, có thể vừa được người khác đổi. Bấm Tải lại để xem trạng thái mới.");
    expect(saleRefusalText(failed("MSG-GEN-09", { lotCode: "B02" }, 400))).toBeUndefined();
    expect(saleRefusalText(failed("MSG-GEN-09", { reasonCode: "OTHER", lotCode: "B02" }))).toBeUndefined();
  });
  it("says the cage count is locked, from a harvest correction and from a traceability correction alike", () => {
    const text = "Số lồng đã khóa sau khi ghi thu hoạch. Đếm nhầm thì xóa lô rồi ghi lại.";
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "CAGES_LOCKED", lotCode: "LTH000007" }))).toBe(text);
    expect(farmingErrorText(failed("MSG-GEN-09", { reasonCode: "CAGES_LOCKED" }))).toBe(text);
  });
  it("lists the rafts still in use when a zone cannot be stopped", () => {
    expect(operationError(failed("MSG-GEN-06", { raftCodes: ["TBG1-B01", "TBG1-B02"] })))
      .toBe("Chưa thể ngừng sử dụng vùng vì còn 2 bè đang sử dụng: TBG1-B01, TBG1-B02. Hãy ngừng sử dụng các bè này trước.");
    // Without the codes the generic message stays.
    expect(operationError(failed("MSG-GEN-06", {}))).toContain("Bản ghi đang được sử dụng");
  });
  it("leaves any other 409 to the generic wording, and drops a malformed lot code", () => {
    expect(operationError(failed("MSG-GEN-09", {}))).toBe("Bản ghi đang ở trạng thái không cho phép việc này, có thể vừa được người khác đổi. Bấm Tải lại để xem trạng thái mới.");
    expect(projectFarmingProblem({ lotCode: "<b>x</b>" })).toBeUndefined();
  });
  it("words the refusals of the weighing sheets by their reason code, naming the sheet", () => {
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "SHEET_INVOICED", sheetCode: "LTH000007-P1" }))).toContain("Phiếu cân LTH000007-P1 đã có hóa đơn");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "CAGE_MOVE_REFUSED", sheetCode: "LTH000007-P2" }))).toContain("chỉ Chủ hợp tác xã chuyển được lồng");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "SHEET_HAS_WEIGHING", sheetCode: "LTH000007-P2" }))).toContain("không xóa được");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "LAST_SHEET" }))).toContain("ít nhất một phiếu cân");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "SEVERAL_WEIGHING_SHEETS", lotCode: "LTH000007", sheetCodes: ["LTH000007-P1", "LTH000007-P2"] }))).toContain("LTH000007-P1, LTH000007-P2");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "REQUEST_NOT_ACCEPTED", sheetCode: "LTH000007-P1", requestCode: "YC000003" }))).toContain("YC000003");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "LOT_HAS_SEVERAL_LINES" }))).toContain("nhiều dòng sản phẩm");
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "PLAN_ORDER_INVOICED", orderCode: "DH000004", sheetCode: "LTH000007-P1" }))).toContain("Đơn DH000004");
    expect(operationError(failed("MSG-GEN-01", { field: "Sales order" }, 400))).toContain("Đơn đặt hàng không hợp lệ");
  });
  it("says a lot that has weighed every harvested cage takes no more, and what to do", () => {
    const text = "Lô đã cân đủ số lồng đã thu nên không cân thêm được. Muốn cân lồng này, hãy xóa hoặc chuyển một lồng đã cân.";
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "LOT_CAGES_FULL", lotCode: "LTH000007" }))).toBe(text);
    expect(sheetRefusalText(failed("MSG-GEN-09", { reasonCode: "LOT_CAGES_FULL" }))).toBe(text);
  });
  it("lets the BFF pass the names of a sheet refusal and drops a malformed one", () => {
    expect(projectFarmingProblem({ reasonCode: "SHEET_INVOICED", sheetCode: "LTH000007-P1", sheetCodes: ["A-P1"], orderCode: "DH000001", requestCode: "YC000001" })).toEqual({ reasonCode: "SHEET_INVOICED", sheetCode: "LTH000007-P1", sheetCodes: ["A-P1"], orderCode: "DH000001", requestCode: "YC000001" });
    expect(projectFarmingProblem({ sheetCode: "<b>x</b>" })).toBeUndefined();
  });
  it("names the sheet in the refusals of an invoice line taken from a sheet", () => {
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "WEIGHING_NOT_AGREED", lotCode: "B02", sheetCode: "B02-P2" }))).toBe("Phiếu cân B02-P2 đang chờ thương lái đồng ý số cân. Nhờ thương lái xác nhận trên Zalo Mini App rồi lập lại hóa đơn.");
    expect(saleRefusalText(failed("MSG-GEN-09", { reasonCode: "WEIGHING_NOT_COMPLETED", lotCode: "B02", sheetCode: "B02-P2" }))).toContain("Phiếu cân B02-P2 chưa hoàn tất");
    // On an invoice the sheet is already on another invoice; on a cage it is locked: the invoice code tells which.
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "SHEET_INVOICED", sheetCode: "B02-P2", invoiceCode: "HD000009" }))).toBe("Phiếu cân B02-P2 đã có trên hóa đơn HD000009. Hãy bỏ phiếu cân khỏi hóa đơn này, hoặc hủy hóa đơn kia nếu lập nhầm.");
  });
  it("tells the free kg and the kg the line asked when the rest of a lot is held for an order", () => {
    expect(operationError(failed("MSG-GEN-09", { reasonCode: "LOT_FOR_ANOTHER_ORDER", lotCode: "B02", orderCode: "DH000004", freeKg: 12.5, requestedKg: 40 })))
      .toBe("Lô B02 chỉ còn 12,5 kg bán tự do, dòng này lấy 40 kg: phần còn lại giữ cho phiếu cân của đơn DH000004. Hãy chọn phiếu cân của đơn hoặc giảm kg.");
  });
  it("words the 400 of a line whose kg or sheet the API refused", () => {
    expect(saleRefusalText(failed("MSG-GEN-01", { field: "Line 2 kg" }, 400))).toContain("đúng bằng kg của phiếu");
    expect(saleRefusalText(failed("MSG-GEN-01", { field: "Line 1 weighing sheet" }, 400))).toContain("Phiếu cân của một dòng không hợp lệ");
    expect(saleRefusalText(failed("MSG-GEN-01", { field: "Number" }, 400))).toBeUndefined();
  });
});
