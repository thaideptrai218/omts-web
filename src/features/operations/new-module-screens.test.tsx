// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ read: vi.fn(), subjectType: "Trader" }));
vi.mock("./repository", () => ({ createOperationsRepository: () => ({ read: mocks.read }) }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType }, permissions: { functionPermissions: [] } }) }));
import { WorkforceScreen } from "./new-module-screens";
import { ids } from "./__tests__/fixtures";
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => { vi.resetAllMocks(); mocks.subjectType = "Trader"; });
afterEach(cleanup);
describe("new API read screens", () => {
  it("renders an assignment with no check-in as not yet started in the workforce day", async () => {
    mocks.read.mockResolvedValue({ status: "success", data: [{ id: ids.receipt, employeeId: ids.item, employeeName: "QA nhân viên", zoneId: ids.zone, raftId: null, raftCode: null, jobTypeId: null, job: "Chăm sóc", date: "2026-10-31", checkedInAt: null, checkedOutAt: null }] });
    render(<WorkforceScreen />); await screen.findByText("QA nhân viên"); expect(screen.queryByRole("tab", { name: "Chấm công" })).toBeNull(); expect(screen.getAllByText("Chưa vào làm").length).toBeGreaterThan(0);
    // The day list, plus yesterday's list for the night shift still open.
    expect(mocks.read.mock.calls.filter((call) => call[0] === "list" && call[1]?.day)).toHaveLength(2);
  });
});
