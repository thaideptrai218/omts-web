import { describe, expect, it } from "vitest";
import { moveQuestion, notLockedPlansText, planError, shortPlansText, shortQuestion, type Failure } from "./repository";

const refused = (code: string, httpStatus: number, problem?: Failure["problem"]): Failure => ({ status: "error", httpStatus, code, uncertain: false, ...(problem ? { problem } : {}) });
const parameters = { employee_name: "Lan", raft_code: "B01", date: "2026-11-30", new_raft_code: "B02" };

describe("work-day plan messages", () => {
  it("asks the move question of MSG-LABOR-06 in Vietnamese from the parameters of the API, with the date as dd/mm/yyyy", () => {
    const failure = refused("MSG-LABOR-06", 409, { parameters, message: "Lan is already assigned to raft B01 on 30/11/2026. Move Lan to raft B02?" });
    expect(moveQuestion(failure)).toBe("Lan đã được phân công ở bè B01 ngày 30/11/2026. Chuyển Lan sang bè B02?");
    expect(moveQuestion(refused("MSG-LABOR-07", 409, { parameters }))).toBeUndefined();
    expect(moveQuestion(refused("MSG-LABOR-06", 409))).toBeUndefined();
  });

  it("words MSG-LABOR-07 for someone who has checked in and the locked pay period of MSG-LABOR-04", () => {
    expect(planError(refused("MSG-LABOR-07", 409, { parameters: { employee_name: "Lan" } }))).toContain("Lan đã điểm danh");
    expect(planError(refused("MSG-LABOR-07", 409))).toContain("đã điểm danh");
    expect(planError(refused("MSG-LABOR-04", 409, { parameters: { date: "2026-11-02", period: "Tháng 11", locked_until: "2026-11-30" } })))
      .toBe("Không thể thay đổi cho ngày 02/11/2026: bảng lương kỳ Tháng 11 đã khóa đến hết ngày 30/11/2026. Hãy chọn ngày sau 30/11/2026.");
  });

  it("lists the rafts still short when giving out a plan is refused, and keeps the Vietnamese sentence of a plan rule", () => {
    const plans = [{ planId: "a", code: "KNL000001", raftCode: "B01", required: 5, present: 3 }, { planId: "b", code: "KNL000002", raftCode: null, required: 2, present: 0 }];
    expect(shortPlansText(plans)).toBe("bè B01 (3/5), KNL000002 (0/2)");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_SHORT_OF_PEOPLE", plans, message: "x" }))).toContain("bè B01 (3/5)");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_FULL", message: "Kế hoạch đã đủ người." }))).toBe("Kế hoạch đã đủ người.");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_FULL", message: "The plan is full." }))).not.toBe("The plan is full.");
  });

  it("words the refusals of the farming flow by their reason code, never in English", () => {
    for (const reasonCode of ["PLAN_RECORD_REQUIRED", "PLAN_MISMATCH", "BATCH_OTHER_KIND", "PLAN_NOT_RUNNING", "SEED_LOT_SHORT", "SEED_LOT_EMPTY"]) {
      const text = planError(refused("MSG-GEN-09", 409, { reasonCode }));
      expect(text, reasonCode).toMatch(/[ăâđêôơưáàạảãéèẹẻẽíìịỉĩóòọỏõúùụủũýỳỵỷỹ]/i);
    }
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_RECORD_REQUIRED" }))).toContain("khi ghi nhận xong việc");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "BATCH_OTHER_KIND", message: "The batch is another kind." }))).toContain("loại hàu khác");
  });

  it("names the refused fields of a form and the duplicate code", () => {
    const fix = (names: string) => `Chưa lưu được vì các ô sau chưa đúng: ${names}. Sửa các ô này rồi lưu lại.`;
    expect(planError(refused("MSG-GEN-01", 400, { field: "Required people" }))).toBe(fix("Số người cần"));
    expect(planError(refused("MSG-GEN-01", 400, { fields: ["Work date", "Zone"] }))).toBe(fix("Ngày làm, Vùng"));
    expect(planError(refused("MSG-GEN-01", 400, { fields: ["Nursery action", "Source seed lot"] }))).toBe(fix("Công việc ươm, Lô giống nguồn"));
    expect(planError(refused("MSG-GEN-02", 409, { field: "Code", existingId: "x" }))).toContain("Mã kế hoạch này đã có");
  });

  it("asks Chốt khi còn thiếu n người? only for the CONFIRM_SHORT refusal of Chốt lịch", () => {
    expect(shortQuestion(refused("MSG-GEN-09", 409, { reasonCode: "CONFIRM_SHORT", missing: 2, required: 5, present: 3 }))).toBe("Chốt khi còn thiếu 2 người?");
    expect(shortQuestion(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_LOCKED" }))).toBeUndefined();
    expect(shortQuestion(refused("MSG-GEN-09", 400, { reasonCode: "CONFIRM_SHORT", missing: 2 }))).toBeUndefined();
  });

  it("names the plans that are not locked when giving out a KHT is refused, and words the lock refusals in Vietnamese", () => {
    const plans = [{ planId: "a", code: "KNL000001", raftCode: "B01", required: 5, present: 3 }, { planId: "b", code: "KNL000002", raftCode: null, required: 2, present: 2 }];
    expect(notLockedPlansText(plans)).toBe("bè B01, KNL000002");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_NOT_LOCKED", plans, message: "x" }))).toBe("Chưa chốt lịch: bè B01, KNL000002. Hãy chốt lịch của các kế hoạch này trước.");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_NOT_LOCKED", message: "x" }))).toContain("chốt lịch");
    expect(planError(refused("MSG-GEN-09", 409, { reasonCode: "PLAN_LOCKED", message: "x" }))).toContain("mở lại lịch");
  });
});
