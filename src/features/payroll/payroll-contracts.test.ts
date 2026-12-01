import { expect, it } from "vitest";
import { projectHrProblem } from "@/shared/messages/hr-problem";
import { sheetDetail, slipDetail as slipDetailSchema } from "./contracts";
import { detail, slip, slipDetail } from "./payroll-test-fixtures";

it("parses a payslip and a sheet that carry the new days and warnings, and ones that do not", () => {
  expect(slipDetailSchema.parse(slipDetail()).days).toBeUndefined();
  expect(sheetDetail.parse(detail()).warnings).toBeUndefined();
  const withDays = { ...slipDetail(), days: [{ date: "2026-09-01", status: "NoSchedule", statusName: "Không có lịch", minutes: 0, hours: 0, shifts: 0, amount: 0, jobs: [] }] };
  expect(slipDetailSchema.parse(withDays).days).toHaveLength(1);
  const warning = { kind: "NoRate", employeeId: slip().employeeId, employeeName: "A", jobName: "Thu hoạch", dates: null, message: "Thu hoạch chưa có đơn giá giờ." };
  expect(sheetDetail.parse({ ...detail(), warnings: [warning], slips: [{ ...slip(), warnings: [warning] }] }).slips[0].warnings).toHaveLength(1);
});

it("lets a long per-employee hint and the lines of a refused sheet through the problem allow-list, and nothing else", () => {
  const hint = `Kỳ này chưa có nhân viên nào có lương: ${"Hà: 1 ngày chấm công thiếu giờ vào hoặc ra (02/09). ".repeat(20)}`;
  const projected = projectHrProblem({ field: "Period", hint, secret: "x", items: [{ kind: "BelowThreshold", employeeName: "Hà", message: "Hà: giờ làm chưa đủ mức tính công.", token: "x" }] });
  expect(projected?.hint).toBe(hint);
  expect(projected?.items?.[0]).toEqual({ kind: "BelowThreshold", employeeName: "Hà", message: "Hà: giờ làm chưa đủ mức tính công." });
  expect(projected).not.toHaveProperty("secret");
});
