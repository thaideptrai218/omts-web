import type { Failure } from "@/features/input-items/repository";
import { planError } from "@/features/work-day-plans/repository";

/**
 * The text of a failed call of an attendance session: the refusals the screen can explain (no position, a session too long, a closed one, a hand record that needs its reason), otherwise the usual
 * wording of a plan call. The API's own Vietnamese sentence of a 409 is kept by `planError`.
 */
export function sessionError(result: Failure): string {
  const { problem } = result;
  if (result.httpStatus === 409) {
    if (problem?.reasonCode === "LOCATION_REQUIRED") return "Hợp tác xã yêu cầu vị trí khi điểm danh. Hãy bật vị trí của trình duyệt rồi mở lại.";
    if (problem?.reasonCode === "SESSION_TOO_LONG") return "Phiên điểm danh đã kéo dài tối đa 4 giờ. Hãy đóng phiên rồi mở phiên mới.";
    if (problem?.reasonCode === "SESSION_CLOSED") return "Phiên điểm danh đã đóng. Hãy mở phiên mới.";
  }
  if (result.httpStatus === 400) {
    if (problem?.field === "Reason") return "Nhập lý do ghi tay: nhân viên này có lần quét bị từ chối.";
    if (problem?.field === "Browser location") return "Vị trí của trình duyệt không hợp lệ. Hãy thử lấy vị trí lại.";
    if (problem?.field === "Date (today only)") return "Chỉ điểm danh được trong ngày làm của kế hoạch.";
  }
  if (result.httpStatus === 429) return "Thao tác quá nhanh. Hãy đợi một phút rồi thử lại.";
  if (result.httpStatus === 503) return "Dịch vụ vị trí (Zalo) chưa trả lời, chưa có thay đổi nào được lưu. Hãy thử lại sau ít phút.";
  return planError(result);
}
