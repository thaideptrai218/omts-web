// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ detail: vi.fn(), lock: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { detail: mocks.detail, lock: mocks.lock } }));
import { ToastProvider } from "@/components/ui/toast-provider";
import type { WorkDayPlan } from "./contracts";
import { LockNowButton, notLockedPlanOf } from "./lock-now-button";
import { PlanLockedProvider } from "./plan-locked-context";
import { planError } from "./repository";
import { hrProblemMessage } from "@/shared/messages/hr-problem";

const planId = "50000000-0000-4000-8000-000000000001";
const plan = (missing = 0, patch: object = {}) => ({ id: planId, code: "KNL000007", status: "Staffing", rowVersion: "v1", staffing: { required: 5, confirmed: 5 - missing, outsiders: 0, present: 5 - missing, missing, invited: 0, full: missing === 0 }, ...patch }) as unknown as WorkDayPlan;

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(cleanup);
const view = (onLocked = vi.fn()) => { render(<ToastProvider><LockNowButton planId={planId} planCode="KNL000007" onLocked={onLocked} /></ToastProvider>); return onLocked; };

describe("a check-in refused because the plan is not locked", () => {
  it("names the plan from either way a failure travels, and only for PLAN_NOT_LOCKED with both facts", () => {
    const named = { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007" };
    expect(notLockedPlanOf({ hrProblem: named })).toEqual({ planId, planCode: "KNL000007" });
    expect(notLockedPlanOf({ problem: named })).toEqual({ planId, planCode: "KNL000007" });
    expect(notLockedPlanOf({ hrProblem: { ...named, planCode: undefined } })).toBeUndefined();
    expect(notLockedPlanOf({ hrProblem: { ...named, reasonCode: "PLAN_CLOSED" } })).toBeUndefined();
    expect(notLockedPlanOf(undefined)).toBeUndefined();
  });

  it("says Kế hoạch KNL… chưa chốt lịch with the code, in every screen's wording", () => {
    const sentence = "Kế hoạch KNL000007 chưa chốt lịch. Hãy chốt lịch trước.";
    expect(hrProblemMessage("MSG-GEN-09", { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007" })).toBe(sentence);
    expect(planError({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007", message: "x" } })).toBe(sentence);
  });

  it("locks the plan it names after the usual question and tells the screen so the check-in can be tried again", async () => {
    mocks.detail.mockResolvedValue({ status: "success", data: plan() });
    mocks.lock.mockResolvedValue({ status: "success", data: plan(0, { status: "Locked" }) });
    const onLocked = view();
    fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
    expect(await screen.findByText(/Chốt lịch KNL000007\?/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.lock).toHaveBeenCalledWith(planId, false, "v1"));
    await waitFor(() => expect(onLocked).toHaveBeenCalledTimes(1));
  });

  it("asks Chốt khi còn thiếu n người? for a short plan and sends confirmShort", async () => {
    mocks.detail.mockResolvedValue({ status: "success", data: plan(2) });
    mocks.lock.mockResolvedValue({ status: "success", data: plan(2, { status: "Locked" }) });
    view();
    fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
    expect(await screen.findByText(/Chốt khi còn thiếu 2 người\?/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.lock).toHaveBeenCalledWith(planId, true, "v1"));
  });

  it("changes nothing when the person says no, and shows why when the plan cannot be read", async () => {
    mocks.detail.mockResolvedValueOnce({ status: "success", data: plan() }).mockResolvedValueOnce({ status: "error", httpStatus: 403, code: "MSG02", uncertain: false });
    const onLocked = view();
    fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
    fireEvent.click(await screen.findByRole("button", { name: "Quay lại" }));
    expect(mocks.lock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(onLocked).not.toHaveBeenCalled();
  });

  it("tells the plan behind a form only about the plan it records from, not about another plan locked inside it", async () => {
    mocks.detail.mockResolvedValue({ status: "success", data: plan() });
    mocks.lock.mockResolvedValue({ status: "success", data: plan(0, { status: "Locked" }) });
    const same = vi.fn(), other = vi.fn();
    for (const [id, told] of [[planId, same], ["50000000-0000-4000-8000-000000000002", other]] as const) {
      render(<ToastProvider><PlanLockedProvider planId={id} onLocked={told}><LockNowButton planId={planId} planCode="KNL000007" /></PlanLockedProvider></ToastProvider>);
      fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(mocks.lock).toHaveBeenCalledTimes(told === same ? 1 : 2));
      await new Promise((resolve) => setTimeout(resolve, 50));
      cleanup();
    }
    expect(same).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });
});
