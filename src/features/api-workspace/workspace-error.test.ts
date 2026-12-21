import { expect, it } from "vitest";
import { workspaceError } from "./workspace-error";
import { isPermissionDenied } from "@/components/feedback/permission-denied-notice";

const failed = (extra: Partial<Parameters<typeof workspaceError>[0]>) => workspaceError({ status: "error", httpStatus: 400, uncertain: false, ...extra });

it("distinguishes a missing record from an answer the screen cannot read", () => {
  expect(failed({ httpStatus: 404 })).toContain("Không tìm thấy bản ghi");
  expect(failed({ httpStatus: 502 })).toContain("chưa đọc được");
});

it("keeps an uncertain save outcome ahead of connection diagnostics", () => {
  expect(failed({ httpStatus: 503, uncertain: true })).toContain("Chưa biết việc vừa làm đã lưu hay chưa");
  expect(failed({ httpStatus: 0 })).toBe("Không kết nối được máy chủ. Hãy thử lại sau ít phút.");
});

it("names the field the backend refused instead of asking to check everything", () => {
  expect(failed({ code: "MSG-GEN-01", userProblem: { field: "Quantity" } })).toBe("Ô “Số lượng” còn trống hoặc nhập chưa đúng. Hãy sửa ô này rồi thử lại.");
  expect(failed({ code: "MSG-GEN-01", userProblem: { field: "lines[1].Quantity" } })).toContain("Ô “Số lượng (dòng 2)”");
  expect(failed({ code: "MSG-GEN-01", userProblem: { field: "Reason", hint: "Tối đa 500 ký tự." } })).toBe("Ô “Lý do”: Tối đa 500 ký tự.");
  expect(failed({ code: "MSG-GEN-01", userProblem: { field: "Reason", hint: "Lý do tối đa 500 ký tự." } })).toBe("Lý do tối đa 500 ký tự.");
  expect(failed({ code: "MSG-GEN-01", userProblem: { fields: ["Name", "Phone number"] } })).toContain("Các ô “Tên”, “Số điện thoại”");
});

it("calls a refused screen parameter a fault of the screen, not of the user's input", () => {
  expect(failed({ screenFault: true })).toContain("Màn hình gửi yêu cầu không đúng");
  expect(failed({ code: "MSG-GEN-01", userProblem: { field: "Sort by" } })).toContain("Màn hình gửi yêu cầu không đúng");
  expect(failed({})).toContain("Màn hình gửi yêu cầu không đúng");
});

it("prefers the backend's Vietnamese sentence and words stale data, session and permission plainly", () => {
  expect(failed({ httpStatus: 409, code: "MSG-GEN-09", userProblem: { detail: "Làn 3 chưa thể đưa vào hoạt động lại." } })).toBe("Làn 3 chưa thể đưa vào hoạt động lại.");
  expect(failed({ httpStatus: 409, code: "MSG-GEN-09", userProblem: { detail: "Farming zone is Discontinued" } })).not.toContain("Farming");
  expect(failed({ httpStatus: 409, code: "MSG06" })).toBe("Dữ liệu vừa được người khác sửa. Bấm Tải lại để xem bản mới rồi làm lại.");
  expect(failed({ httpStatus: 401 })).toContain("Phiên đăng nhập đã kết thúc");
  const denied = failed({ httpStatus: 403, permission: "Edit" });
  expect(denied).toContain("không có quyền sửa");
  expect(isPermissionDenied(denied)).toBe(true);
});
