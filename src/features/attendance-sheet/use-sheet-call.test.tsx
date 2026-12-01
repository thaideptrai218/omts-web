// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { notLockedPlanOf } from "@/features/work-day-plans/lock-now-button";
import { useSheetCall } from "./use-sheet-call";

const planId = "50000000-0000-4000-8000-000000000001";

describe("a sheet write refused because the plan is not locked", () => {
  it("keeps the refusal so the screen can offer Chốt lịch ngay, says it with the plan code, and clears both together", async () => {
    const { result } = renderHook(() => useSheetCall());
    await act(async () => {
      await result.current.run(async () => ({ status: "error" as const, httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007", message: "x" } }));
    });
    expect(result.current.error).toBe("Kế hoạch KNL000007 chưa chốt lịch. Hãy chốt lịch trước.");
    expect(notLockedPlanOf(result.current.failure)).toEqual({ planId, planCode: "KNL000007" });
    act(() => result.current.clear());
    expect(result.current.error).toBeUndefined();
    expect(notLockedPlanOf(result.current.failure)).toBeUndefined();
  });

  it("offers nothing for another refusal", async () => {
    const { result } = renderHook(() => useSheetCall());
    await act(async () => { await result.current.run(async () => ({ status: "error" as const, httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_CLOSED" } })); });
    expect(notLockedPlanOf(result.current.failure)).toBeUndefined();
  });
});
