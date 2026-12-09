import { planGateText, planNotLockedText } from "@/shared/messages/plan-gate-text";
import { nurseryPoolExceededText, stockShortageText, type FarmingProblem } from "./farming-problem";

const harvestFieldText: Record<string, string> = {
  "Purchase request": "Chưa chọn đơn mua cho chuyến thu hoạch này. Hãy chọn một đơn mua đã chấp nhận và còn cần thu.",
  "Lanes": "Làn thu hoạch chưa hợp lệ: chọn ít nhất một làn đang nuôi hoặc đang thu hoạch, không chọn trùng.",
  "Finished lanes": "Làn đánh dấu thu xong phải nằm trong các làn của chuyến thu này.",
  "Photos": "Ảnh chưa hợp lệ: từ 1 đến 3 ảnh JPEG hoặc PNG, mỗi ảnh tối đa 10 MB.",
  "Reason": "Nhập lý do điều chỉnh (tối đa 1.000 ký tự).",
  "Product lines": "Lô đã cân: sửa kg bằng Cân lại, không sửa sản phẩm hay số lồng của lô.",
  "Weighed at": "Giờ cân không được trước giờ thu hoạch hoặc ở tương lai.",
  "Weighed kg": "Kg cân phải lớn hơn 0 và có tối đa 3 số lẻ.",
};
/** MSG-GEN-06 of stopping a zone: the rafts still in use, by code. */
export function zoneStillHasRaftsText(codes: readonly string[]): string {
  return `Chưa thể ngừng sử dụng vùng vì còn ${codes.length} bè đang sử dụng: ${codes.join(", ")}. Hãy ngừng sử dụng các bè này trước.`;
}
export const CAGES_LOCKED_TEXT = "Số lồng đã khóa sau khi ghi thu hoạch. Đếm nhầm thì xóa lô rồi ghi lại.";
/** The reason codes of a refused sale of a lot, worded the same on every screen that shows one. */
const SALE_REASONS: ReadonlySet<string> = new Set(["WEIGHING_NOT_AGREED", "LOT_FOR_ANOTHER_ORDER", "WEIGHING_NOT_COMPLETED"]);
type FailedResult = { httpStatus: number; code?: string; problem?: FarmingProblem };
const kgText = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
/**
 * The refusals of a sale of a lot or of a weighing sheet (409 on an invoice), worded for the invoice screens only: a sheet waiting for the trader to agree to the weighing or to be completed again,
 * kg held back for the sheet of an order, a sheet on another invoice, a line whose kg or sheet the API refused (400), and a lot that cannot be sold any more (the API names the lot and no reason).
 * Only a caller that sells reads these: a lot or sheet code on another screen's refusal means something else.
 */
export function saleRefusalText(result: FailedResult): string | undefined {
  const problem = result.problem;
  if (result.httpStatus === 400 && problem?.field) {
    if (/^Line \d+ kg$/.test(problem.field)) return "Kg của dòng lấy từ phiếu cân phải đúng bằng kg của phiếu. Hãy bỏ dòng đó khỏi hóa đơn rồi chọn lại phiếu cân.";
    if (/^Line \d+ weighing sheet$/.test(problem.field)) return "Phiếu cân của một dòng không hợp lệ: không thuộc lô hoặc đơn của hóa đơn này, hoặc được chọn hai lần. Hãy bỏ dòng đó rồi chọn lại phiếu cân.";
    return undefined;
  }
  if (result.httpStatus !== 409 || !problem) return undefined;
  const sheet = problem.sheetCode, lot = problem.lotCode;
  if (!lot && !sheet) return undefined;
  const where = sheet ? `Phiếu cân ${sheet}` : `Lô ${lot}`;
  if (problem.reasonCode === "WEIGHING_NOT_AGREED") return `${where} đang chờ thương lái đồng ý số cân. Nhờ thương lái xác nhận trên Zalo Mini App rồi lập lại hóa đơn.`;
  if (problem.reasonCode === "WEIGHING_NOT_COMPLETED") return sheet
    ? `Phiếu cân ${sheet} chưa hoàn tất, hoặc có lồng đã sửa sau lần cân gần nhất. Hãy hoàn tất phiếu cân rồi lập lại hóa đơn.`
    : `Lô ${lot} có lồng đã sửa sau lần cân gần nhất. Hãy hoàn tất phiếu cân lại rồi lập hóa đơn.`;
  if (problem.reasonCode === "SHEET_INVOICED") return `${where} đã có trên hóa đơn ${problem.invoiceCode ?? "khác"}. Hãy bỏ phiếu cân khỏi hóa đơn này, hoặc hủy hóa đơn kia nếu lập nhầm.`;
  if (problem.reasonCode === "LOT_FOR_ANOTHER_ORDER") {
    if (problem.freeKg === undefined) return `Lô ${lot} được thu cho một đơn khác chưa hoàn tất nên chưa bán cho đơn này được. Hãy chọn lô của đơn này.`;
    const order = problem.orderCode ? ` của đơn ${problem.orderCode}` : "";
    return `Lô ${lot} chỉ còn ${kgText(problem.freeKg)} kg bán tự do${problem.requestedKg !== undefined ? `, dòng này lấy ${kgText(problem.requestedKg)} kg` : ""}: phần còn lại giữ cho phiếu cân${order}. Hãy chọn phiếu cân của đơn hoặc giảm kg.`;
  }
  if (!problem.reasonCode && lot && (result.code === "MSG-GEN-09" || problem.code === "MSG-GEN-09")) return `Lô ${lot} không còn bán được. Hãy bỏ lô này và chọn lô khác.`;
  return undefined;
}
const named = (code: string | undefined) => code ? ` ${code}` : "";
/**
 * The refusals of the weighing sheets (phiếu cân) of a lot, by the reason code the API sends with its 409 (and 403 for the Owner-only actions); undefined for any other answer.
 * Every sentence says what to do next, and names the sheet when the API names it.
 */
export function sheetRefusalText(result: FailedResult): string | undefined {
  const problem = result.problem, sheet = named(problem?.sheetCode);
  switch (problem?.reasonCode) {
    case "LOT_CAGES_FULL": return "Lô đã cân đủ số lồng đã thu nên không cân thêm được. Muốn cân lồng này, hãy xóa hoặc chuyển một lồng đã cân.";
    case "SEVERAL_WEIGHING_SHEETS": return `Lô có nhiều phiếu cân${problem.sheetCodes?.length ? ` (${problem.sheetCodes.join(", ")})` : ""}. Hãy tải lại và chọn phiếu cân cần cân.`;
    case "SHEET_INVOICED": return problem.invoiceCode ? saleRefusalText(result) : `Phiếu cân${sheet} đã có hóa đơn nên không sửa được. Hủy hóa đơn trước nếu cần sửa số cân.`;
    case "REQUEST_NOT_ACCEPTED": return `Phiếu cân${sheet} thuộc đơn có yêu cầu mua${named(problem.requestCode)} mà Chủ hợp tác xã chưa chấp nhận nên chưa cân được.`;
    case "OWNER_ONLY": return "Chỉ Chủ hợp tác xã làm được việc này.";
    case "CAGE_MOVE_REFUSED": return `Phiếu cân${sheet} đã hoàn tất nên chỉ Chủ hợp tác xã chuyển được lồng của phiếu này.`;
    case "SHEET_HAS_WEIGHING": return `Phiếu cân${sheet} đã có lồng, đã hoàn tất hoặc có báo cáo lồng sai của thương lái nên không xóa được.`;
    case "LAST_SHEET": return "Lô phải còn ít nhất một phiếu cân nên không xóa được phiếu cuối cùng.";
    case "LOT_HAS_SEVERAL_LINES": return "Lô này đã chia thành nhiều dòng sản phẩm nên chưa tạo thêm được phiếu cân.";
    case "PLAN_ORDER_INVOICED": return `Đơn${named(problem.orderCode)} đã có hóa đơn trên phiếu cân${sheet} nên chưa gỡ khỏi kế hoạch thu hoạch được. Hãy hủy hóa đơn đó trước.`;
    default: return undefined;
  }
}
const sheetFieldText: Record<string, string> = {
  "Sales order": "Đơn đặt hàng không hợp lệ: đơn đã hủy hoặc không còn mở. Hãy chọn đơn khác.",
  "Cages": "Phiếu cân đã đủ 1.000 lồng, hoặc chưa có lồng nào để hoàn tất.",
};

/**
 * Vietnamese sentence for the refusals the Nuôi trồng forms understand (stock check, coordinates, harvest numbers, issue owned by a record).
 * Undefined means "use the generic wording of the status".
 */
export function farmingErrorText(result: FailedResult, unit?: string): string | undefined {
  const problem = result.problem;
  if ([result.code, problem?.code, problem?.reasonCode].includes("NURSERY_POOL_EXCEEDED")) return nurseryPoolExceededText(problem);
  if (!problem) return undefined;
  if (result.httpStatus === 409 && problem.raftCodes?.length) return zoneStillHasRaftsText(problem.raftCodes);
  const sheet = sheetRefusalText(result);
  if (sheet) return sheet;
  // The work-day plan gates (409 MSG-GEN-09) of a record or a check-in: one explanation for every form.
  if (result.httpStatus === 409 && problem.reasonCode === "PLAN_NOT_LOCKED" && problem.planCode) return planNotLockedText(problem.planCode);
  const gate = result.httpStatus === 409 ? planGateText(problem.reasonCode) : undefined;
  if (gate) return gate;
  if (result.httpStatus === 409 && problem.reasonCode === "CAGES_LOCKED") return CAGES_LOCKED_TEXT;
  if (problem.reasonCode && SALE_REASONS.has(problem.reasonCode)) return saleRefusalText(result);
  if (problem.reasonCode === "SEEDING_COMPLETED") return "Chu kỳ đã đánh dấu hoàn tất thả giống nên không thể ghi nhận, sửa hoặc xóa lần thả. Hãy tải lại để xem trạng thái mới.";
  if (problem.hint && /[À-ỹ]/.test(problem.hint)) return problem.hint;
  // A question the backend asks (over plan, empty seeding, owner approval) is answered in the form; it is not an error to show.
  if (result.httpStatus === 409 && problem.confirmFlag) return "";
  if (result.code === "MSG-INPUT-01" || problem.code === "MSG-INPUT-01") return `Không đủ hàng trong kho để ghi nhận. ${stockShortageText(problem, unit)}`;
  if (problem.code === "MSG-GEN-09" && problem.sourceKind && problem.sourceKind !== "None")
    return `Phiếu xuất này do ${problem.sourceKind === "Seeding" ? "lần thả giống" : "lần sử dụng vật tư"} tạo ra. Hãy sửa hoặc gỡ trên bản ghi đó, không sửa ở màn Xuất dùng.`;
  if (result.httpStatus !== 400) return undefined;
  if (problem.field === "Latitude" || problem.field === "Longitude") return "Tọa độ không hợp lệ: không được là (0, 0) và vĩ độ, kinh độ không được bị đảo chỗ. Hãy chọn lại vị trí trên bản đồ.";
  if (problem.field === "Number of cages") return "Số lồng phải lớn hơn 0 và tối đa 100.000, có tối đa 2 chữ số thập phân (0,5 là nửa lồng).";
  if (problem.field === "Estimated kg") return "Kg ước tính không hợp lệ: phải lớn hơn 0 và không quá 10 lần số lồng nhân kg/lồng. Để trống để hệ thống tự tính theo số lồng.";
  if (problem.field === "Over plan reason") return "Nhập lý do khi xác nhận vượt kế hoạch (tối đa 1.000 ký tự).";
  // Every other harvest field the backend names (MSG-GEN-01): say which one, never only "thông tin chưa hợp lệ".
  const harvest = problem.field ? harvestFieldText[problem.field] ?? sheetFieldText[problem.field] : undefined;
  if (harvest) return harvest;
  return undefined;
}
