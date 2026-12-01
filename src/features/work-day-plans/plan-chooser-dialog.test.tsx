// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), lock: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { list: mocks.list, detail: mocks.detail, lock: mocks.lock } }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ children, title }: { children: import("react").ReactNode; title: string }) => <section role="dialog" aria-label={title}>{children}</section> }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { PlanChooserDialog } from "./plan-chooser-dialog";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const zone = { id: "z", code: "V01", name: "Vùng 1" };
const staffing = { present: 2, required: 2, confirmed: 2, outsiders: 0, missing: 0, invited: 0, full: true };
const plan = (id: string, status: string, workDate: string, patch: object = {}) => ({ id, code: `KNL${id}`, kind: "Nursery", nurseryAction: "Start", status, workDate, zone, staffing, nurseryBatch: null, raft: null, rowVersion: "v1", allowed: { canLock: false }, ...patch });
const view = () => render(<ToastProvider><PlanChooserDialog kind="Nursery" zoneIds={["z"]} onPick={vi.fn()} onClose={vi.fn()} /></ToastProvider>);
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("choosing the plan of a record", () => {
  it("cannot choose a Đủ người plan of today (Chốt lịch trước) or any plan of a later day (Chưa đến ngày làm); a locked plan and a past day keep their old rule", async () => {
    mocks.list.mockResolvedValue({ status: "success", data: [plan("1", "Ready", today), plan("2", "Staffing", "2999-01-01"), plan("3", "Locked", today), plan("4", "Ready", "2020-01-01"), plan("5", "Staffing", "2020-01-01", { staffing: { ...staffing, present: 1, missing: 1, full: false } })] });
    view();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Chọn" })).toHaveLength(5));
    const choose = screen.getAllByRole("button", { name: "Chọn" }) as HTMLButtonElement[];
    expect(choose.map((button) => button.disabled)).toEqual([true, true, false, false, true]);
    expect(choose[0].title).toBe("Chốt lịch trước");
    expect(choose[1].title).toBe("Chưa đến ngày làm");
    expect(choose[4].title).toBe("Kế hoạch chưa đủ người");
    expect(screen.getAllByText("Chốt lịch trước")).toHaveLength(1);
    expect(screen.getAllByText("Chưa đến ngày làm")).toHaveLength(1);
  });

  it("offers Chốt lịch ngay for today's unlocked plan to whoever may lock it, reads the list again after, and tells anyone else whom to ask", async () => {
    mocks.list.mockResolvedValue({ status: "success", data: [plan("1", "Ready", today, { allowed: { canLock: true } }), plan("2", "Ready", today, { responsible: { id: "a", name: "Trần Quản Lý" } }), plan("3", "Staffing", "2999-01-01", { allowed: { canLock: true } })] });
    mocks.detail.mockResolvedValue({ status: "success", data: plan("1", "Ready", today, { allowed: { canLock: true } }) });
    mocks.lock.mockResolvedValue({ status: "success", data: plan("1", "Locked", today) });
    view();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Chọn" })).toHaveLength(3));
    expect(screen.getAllByRole("button", { name: "Chốt lịch ngay" })).toHaveLength(1);
    expect(screen.getByText("Nhờ người phụ trách Trần Quản Lý chốt lịch.")).toBeTruthy();
    const first = screen.getAllByRole("row")[1];
    expect(within(first).getByText("Chốt lịch trước")).toBeTruthy();
    fireEvent.click(within(first).getByRole("button", { name: "Chốt lịch ngay" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.lock).toHaveBeenCalledWith("1", false, "v1"));
    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
  });
});
