import type { WorkspaceResult } from "./workspace-repository";
import { formatMessage } from "@/shared/messages/message-catalog";
import { isSrsMessageCode } from "@/shared/messages/backend-message-code";
import { hrProblemMessage } from "@/shared/messages/hr-problem";
import {
  invalidFieldText, isVietnameseText, NOT_FOUND_TEXT, OFFLINE_TEXT, permissionDeniedText, SCREEN_FAULT_TEXT, SESSION_ENDED_TEXT, SESSION_ENDED_UNSURE_TEXT,
  SOME_FIELD_TEXT, STALE_DATA_TEXT, UNSURE_RESULT_TEXT,
} from "@/shared/messages/failure-text";

const INVALID_CODES = new Set(["MSG01", "MSG-GEN-01"]);

/**
 * The one sentence a screen shows for a failed request: specific when the answer says what is wrong (the backend's Vietnamese text,
 * the field it names, the right that is missing), and always with what to do next. No codes or developer words.
 */
export function workspaceError(result: Exclude<WorkspaceResult<unknown>, { status: "success" }>) {
  if (result.httpStatus === 401) return result.uncertain ? SESSION_ENDED_UNSURE_TEXT : SESSION_ENDED_TEXT;
  if (result.httpStatus === 403) return permissionDeniedText(result.permission);
  // Payroll and attendance failures carry the values of their message (names, dates, amounts): fill the Vietnamese template with them.
  const specific = hrProblemMessage(result.code, result.hrProblem);
  if (specific) return specific;
  // The web's own request was refused before it reached the backend: the user cannot fix that by changing what they typed.
  if (result.screenFault) return SCREEN_FAULT_TEXT;
  if (INVALID_CODES.has(result.code ?? "") || result.httpStatus === 400 && !result.code) {
    const named = result.userProblem ?? result.problem ?? (result.field ? { field: result.field } : undefined);
    return invalidFieldText(named) ?? (result.code || named ? SOME_FIELD_TEXT : SCREEN_FAULT_TEXT);
  }
  if (result.code === "MSG06") return STALE_DATA_TEXT;
  // A refusal the backend wrote in Vietnamese for this very case says more than the catalogue sentence of its code.
  const own = [result.userProblem?.detail, result.userProblem?.hint, result.problem?.detail, result.problem?.message].find(isVietnameseText);
  if (own) return own;
  if (isSrsMessageCode(result.code)) return formatMessage({ code: result.code });
  if (result.code === "MSG03") return "Thông tin này đã có trên hệ thống. Hãy mở bản ghi hiện có để đối chiếu thay vì tạo thêm.";
  if (result.code === "MSG11") return "Bản ghi đang được dùng ở nơi khác nên chưa đổi trạng thái được. Hãy gỡ các liên kết đó trước.";
  if (result.uncertain) return UNSURE_RESULT_TEXT;
  if (result.httpStatus === 404) return NOT_FOUND_TEXT;
  if (result.httpStatus === 409) return STALE_DATA_TEXT;
  if (result.httpStatus === 429) return "Bạn thao tác quá nhanh. Hãy chờ ít phút rồi thử lại.";
  if (result.httpStatus === 502) return "Máy chủ trả về dữ liệu mà màn hình này chưa đọc được. Hãy tải lại trang; nếu vẫn gặp, báo cho quản trị viên.";
  if (result.httpStatus >= 500 || result.httpStatus === 0) return OFFLINE_TEXT;
  return "Chưa làm được việc này. Hãy tải lại trang rồi thử lại; nếu vẫn gặp, báo cho quản trị viên.";
}
