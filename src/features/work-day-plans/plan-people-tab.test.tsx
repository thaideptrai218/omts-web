// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ confirm: vi.fn(), confirmEmployee: vi.fn(), removeMember: vi.fn(), invite: vi.fn(), detail: vi.fn(), payOutsider: vi.fn(), addOutsider: vi.fn(), roster: vi.fn(), dayState: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: mocks }));
vi.mock("./invite-roster", () => ({ loadInviteRoster: mocks.roster, loadDayState: mocks.dayState }));
vi.mock("@/features/payroll/repository", () => ({ payrollRepository: { payers: vi.fn().mockResolvedValue({ status: "success", data: [] }) } }));
vi.mock("@/features/payroll/use-bank-accounts", () => ({ useBankAccounts: () => [] }));
import { ToastProvider } from "@/components/ui/toast-provider";
import type { WorkDayPlan } from "./contracts";
import { PlanPeopleTab } from "./plan-people-tab";
import type { PlanRights } from "./use-plan-rights";

const rights: PlanRights = { owner: true, can: () => true, canReadPeople: () => true, canPay: true, canReadHires: true };
const base = {
  id: "50000000-0000-4000-8000-000000000001", code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2026-11-30", zone: { id: "z", code: "KV01", name: "Khu 1" }, raft: { id: "r", code: "B01" },
  requiredPeople: 2, staffing: { required: 2, confirmed: 1, outsiders: 0, present: 1, missing: 1, invited: 1, full: false }, rowVersion: "v1",
  allowed: { canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: true },
  members: [
    { id: "m1", employeeId: "e1", code: "NV01", name: "Lan", phoneNumber: "0912", state: "Invited", deadline: "2026-11-30T07:30:00+07:00" },
    { id: "m2", employeeId: "e2", code: "NV02", name: "Minh", state: "ConfirmedOnBehalf", respondedAt: "2026-11-30T06:00:00+07:00", reason: "Gọi điện xác nhận", confirmedBy: "Hải" },
    { id: "m3", employeeId: "e3", code: "NV03", name: "Nam", state: "Declined" },
  ],
  outsiders: [{ id: "o1", people: 1, ratePerSession: 300000, amount: 300000, payeeName: "Ông Ba", paid: false }],
} as unknown as WorkDayPlan;
const renderTab = (plan: WorkDayPlan = base, onPlan = vi.fn()) => { render(<ToastProvider><PlanPeopleTab plan={plan} rights={rights} onPlan={onPlan} /></ToastProvider>); return onPlan; };

const hoa = { id: "e9", code: "NV09", name: "Hoa", phone: "0900", kind: "Staff", zones: [{ id: "z", code: "KV01", name: "Khu 1" }] };
const bao = { id: "e8", code: "NV08", name: "Bảo", phone: "0911", kind: "SeasonalWorker", zones: [] };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.roster.mockResolvedValue({ status: "success", data: [hoa, bao] });
  mocks.dayState.mockResolvedValue({ availability: new Map(), codes: new Map() });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const openInvite = async () => { fireEvent.click(screen.getByRole("button", { name: "Mời thêm" })); return within(await screen.findByRole("dialog", { name: "Mời thêm vào KNL000001" })); };

describe("Người tham gia", () => {
  it("shows the people summary on top, and the members with their state and answer; Xác nhận thay is offered only to people who have not said yes", () => {
    renderTab();
    expect(screen.getByRole("status").textContent).toContain("Thiếu 1 người");
    expect(screen.getByTestId("people-count").textContent).toBe("Cần 2 · Đã nhận 1");

    const row = (name: string) => screen.getByRole("row", { name: new RegExp(name) });
    expect(within(row("Lan")).getByText("Đã mời")).toBeTruthy();
    expect(within(row("Lan")).getByRole("button", { name: "Xác nhận thay" })).toBeTruthy();
    expect(within(row("Nam")).getByRole("button", { name: "Xác nhận thay" })).toBeTruthy();
    expect(within(row("Minh")).getByText("Xác nhận thay")).toBeTruthy();
    expect(within(row("Minh")).queryByRole("button", { name: "Xác nhận thay" })).toBeNull();
    expect(within(row("Minh")).getByText(/Gọi điện xác nhận/)).toBeTruthy();
  });

  it("keeps the actions of the tab in its footer: Thêm người ngoài, Thanh toán thuê ngoài and Mời thêm", () => {
    renderTab();
    expect(screen.getByRole("button", { name: "Thêm người ngoài" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thanh toán thuê ngoài" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mời thêm" })).toBeTruthy();
  });

  it("requires a reason to confirm on behalf and replaces the plan with the answer", async () => {
    const answered = { ...base, status: "Ready" };
    mocks.confirm.mockResolvedValue({ status: "success", data: answered });
    const onPlan = renderTab();
    fireEvent.click(within(screen.getByRole("row", { name: /Lan/ })).getByRole("button", { name: "Xác nhận thay" }));
    const agree = await screen.findByRole("button", { name: "Đồng ý" });
    expect((agree as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Lý do"), { target: { value: "Gọi điện" } });
    fireEvent.click(agree);
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalledWith(base.id, "m1", "Gọi điện"));
    await waitFor(() => expect(onPlan).toHaveBeenCalledWith(answered));
  });

  it("asks the move question when the person is on another raft that day and sends it again with moveExisting", async () => {
    mocks.confirm.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-LABOR-06", uncertain: false, problem: { parameters: { employee_name: "Lan", raft_code: "B02", date: "2026-11-30", new_raft_code: "B01" } } })
      .mockResolvedValueOnce({ status: "success", data: base });
    renderTab();
    fireEvent.click(within(screen.getByRole("row", { name: /Lan/ })).getByRole("button", { name: "Xác nhận thay" }));
    fireEvent.change(await screen.findByLabelText("Lý do"), { target: { value: "Gọi điện" } });
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    // The first answer closes its dialog before the move question opens: wait for the question, then for its own button.
    expect(await screen.findByText("Lan đã được phân công ở bè B02 ngày 30/11/2026. Chuyển Lan sang bè B01?")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.confirm).toHaveBeenLastCalledWith(base.id, "m1", "Gọi điện", true));
  });

  it("shows the refusal of a removal of someone who has checked in", async () => {
    mocks.removeMember.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-LABOR-07", uncertain: false, problem: { parameters: { employee_name: "Minh" } } });
    renderTab();
    fireEvent.click(within(screen.getByRole("row", { name: /Minh/ })).getByRole("button", { name: "Gỡ Minh" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Minh đã điểm danh");
  });

  it("opens the picker in a dialog from Mời thêm: staff of the plan zone first, Thời vụ by its scope", async () => {
    renderTab();
    const dialog = await openInvite();
    expect(await dialog.findByRole("checkbox", { name: "Chọn Hoa" })).toBeTruthy();
    expect(dialog.queryByRole("checkbox", { name: "Chọn Bảo" })).toBeNull();
    fireEvent.click(dialog.getByRole("radio", { name: "Thời vụ" }));
    expect(dialog.getByRole("checkbox", { name: "Chọn Bảo" })).toBeTruthy();
    expect(dialog.queryByRole("checkbox", { name: "Chọn Hoa" })).toBeNull();
  });

  it("confirms a ticked person on their behalf only with the one shared reason, without inviting them", async () => {
    const answered = { ...base, status: "Ready", members: [...base.members!, { id: "m9", employeeId: "e9", code: "NV09", name: "Hoa", state: "ConfirmedOnBehalf" }] } as unknown as WorkDayPlan;
    mocks.confirmEmployee.mockResolvedValue({ status: "success", data: answered });
    const onPlan = renderTab();
    const dialog = await openInvite();
    fireEvent.click(await dialog.findByRole("checkbox", { name: "Chọn Hoa" }));
    fireEvent.click(dialog.getByRole("switch", { name: "Đã đồng ý: Hoa" }));
    fireEvent.click(dialog.getByRole("button", { name: "Xác nhận 1 người" }));
    expect((await screen.findByRole("alert")).textContent).toContain("lý do");
    expect(mocks.confirmEmployee).not.toHaveBeenCalled();
    const reason = dialog.getByRole("combobox", { name: /Lý do xác nhận thay/ });
    fireEvent.focus(reason);
    fireEvent.mouseDown(await dialog.findByRole("option", { name: "Báo trực tiếp" }));
    fireEvent.click(dialog.getByRole("button", { name: "Xác nhận 1 người" }));
    await waitFor(() => expect(mocks.confirmEmployee).toHaveBeenCalledWith(base.id, "e9", "Báo trực tiếp", false));
    expect(mocks.invite).not.toHaveBeenCalled();
    await waitFor(() => expect(onPlan).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mời thêm vào KNL000001" })).toBeNull());
  });

  it("only invites, with no reason asked, when the switch stays off", async () => {
    mocks.invite.mockResolvedValue({ status: "success", data: base });
    renderTab();
    const dialog = await openInvite();
    fireEvent.click(await dialog.findByRole("checkbox", { name: "Chọn Hoa" }));
    fireEvent.click(dialog.getByRole("button", { name: "Mời 1 người" }));
    await waitFor(() => expect(mocks.invite).toHaveBeenCalledWith(base.id, ["e9"], 30));
    expect(mocks.confirmEmployee).not.toHaveBeenCalled();
  });

  it("shows the answer deadline with the minutes left for an invited person", () => {
    const deadline = new Date(Date.now() + 12 * 60_000 - 5_000).toISOString();
    renderTab({ ...base, members: [{ id: "m1", employeeId: "e1", name: "Lan", state: "Invited", deadline }] } as unknown as WorkDayPlan);
    expect(screen.getByTestId("remaining-m1").textContent).toBe("còn 12 phút");
  });

  it("offers Mời lại on an expired, declined or unsuccessful row (the same person, 30 minutes) and on no other", async () => {
    const members = ["Invited", "Accepted", "Expired", "Declined", "Unsuccessful"].map((state, index) => ({ id: `m${index}`, employeeId: `e${index}`, name: `Người ${state}`, state, hasAccount: true }));
    const answered = { ...base, members: [{ ...members[2], state: "Invited", deadline: "2026-11-30T07:00:00+07:00" }] } as unknown as WorkDayPlan;
    mocks.invite.mockResolvedValue({ status: "success", data: answered });
    const onPlan = renderTab({ ...base, members } as unknown as WorkDayPlan);
    const again = (state: string) => within(screen.getByRole("row", { name: new RegExp(`Người ${state}`) })).queryByRole("button", { name: "Mời lại" });
    expect(again("Invited")).toBeNull();
    expect(again("Accepted")).toBeNull();
    expect(again("Declined")).toBeTruthy();
    expect(again("Unsuccessful")).toBeTruthy();
    fireEvent.click(again("Expired")!);
    await waitFor(() => expect(mocks.invite).toHaveBeenCalledWith(base.id, ["e2"], 30));
    await waitFor(() => expect(onPlan).toHaveBeenCalledWith(answered));
    expect(await screen.findByText(/Hạn trả lời đến/)).toBeTruthy();
  });

  it("says a person without an account only gets the invitation through Zalo ZNS, links to Xác nhận thay, and still allows Mời lại", () => {
    renderTab({ ...base, members: [
      { id: "m1", employeeId: "e1", name: "Lan", state: "Expired", hasAccount: false },
      { id: "m2", employeeId: "e2", name: "Minh", state: "Invited", hasAccount: true, zaloLinked: false },
      { id: "m3", employeeId: "e3", name: "Nam", state: "Accepted", hasAccount: false },
    ] } as unknown as WorkDayPlan);
    const lan = screen.getByRole("row", { name: /Lan/ });
    expect(screen.getByTestId("no-account-m1").textContent).toContain("Chưa có tài khoản — lời mời chỉ tới qua Zalo ZNS, nên gọi điện và");
    expect(within(screen.getByTestId("no-account-m1")).getByRole("button", { name: "Xác nhận thay" })).toBeTruthy();
    expect((within(lan).getByRole("button", { name: "Mời lại" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("no-zalo-m2").textContent).toContain("Chưa liên kết Zalo");
    expect(screen.queryByTestId("no-account-m3")).toBeNull();
  });

  it("confirms on behalf from the no-account badge", async () => {
    mocks.confirm.mockResolvedValue({ status: "success", data: base });
    renderTab({ ...base, members: [{ id: "m1", employeeId: "e1", name: "Lan", state: "Expired", hasAccount: false }] } as unknown as WorkDayPlan);
    fireEvent.click(within(screen.getByTestId("no-account-m1")).getByRole("button", { name: "Xác nhận thay" }));
    fireEvent.change(await screen.findByLabelText("Lý do"), { target: { value: "Gọi điện" } });
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalledWith(base.id, "m1", "Gọi điện"));
  });

  it("reads the plan again when the window gets focus", async () => {
    const fresh = { ...base, rowVersion: "v2" } as unknown as WorkDayPlan;
    mocks.detail.mockResolvedValue({ status: "success", data: fresh });
    const onPlan = renderTab();
    fireEvent.focus(window);
    await waitFor(() => expect(onPlan).toHaveBeenCalledWith(fresh));
    expect(mocks.detail).toHaveBeenCalledWith(base.id, expect.any(AbortSignal));
  });

  describe("polling while the plan is still being staffed", () => {
    const fresh = { ...base, rowVersion: "v3" } as unknown as WorkDayPlan;
    it("reads the plan every 30 seconds while it is Chưa đủ người or Đủ người, aborts when the tab goes, and stops once it is locked", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mocks.detail.mockResolvedValue({ status: "success", data: fresh });
      const onPlan = renderTab();
      await vi.advanceTimersByTimeAsync(29_000);
      expect(mocks.detail).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2_000);
      await waitFor(() => expect(onPlan).toHaveBeenCalledWith(fresh));
      expect(mocks.detail.mock.calls[0][1]).toBeInstanceOf(AbortSignal);
      const signal = mocks.detail.mock.calls[0][1] as AbortSignal;
      cleanup();
      expect(signal.aborted).toBe(true);
      mocks.detail.mockClear();
      renderTab({ ...base, status: "Locked" } as WorkDayPlan);
      await vi.advanceTimersByTimeAsync(95_000);
      expect(mocks.detail).not.toHaveBeenCalled();
    });

    it("does not read the plan while a dialog that writes is open", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mocks.detail.mockResolvedValue({ status: "success", data: fresh });
      const onPlan = renderTab();
      fireEvent.click(screen.getByRole("button", { name: "Mời thêm" }));
      await screen.findByRole("dialog", { name: "Mời thêm vào KNL000001" });
      await vi.advanceTimersByTimeAsync(65_000);
      expect(mocks.detail).not.toHaveBeenCalled();
      expect(onPlan).not.toHaveBeenCalled();
    });

    it("drops a read that was on its way when a write finished, so the older read never replaces the answer", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      let finish: (value: unknown) => void = () => undefined;
      mocks.detail.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
      const answered = { ...base, rowVersion: "v2", status: "Ready" } as unknown as WorkDayPlan;
      mocks.removeMember.mockResolvedValue({ status: "success", data: answered });
      const onPlan = renderTab();
      await vi.advanceTimersByTimeAsync(31_000);
      await waitFor(() => expect(mocks.detail).toHaveBeenCalledTimes(1));
      fireEvent.click(screen.getByRole("button", { name: "Gỡ Lan" }));
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(onPlan).toHaveBeenCalledWith(answered));
      finish({ status: "success", data: { ...base, rowVersion: "old" } });
      await vi.advanceTimersByTimeAsync(1_000);
      expect(onPlan).toHaveBeenCalledTimes(1);
    });
  });

  it("stops inviting and confirming while the schedule is locked, but still lets people be removed", () => {
    renderTab({ ...base, status: "Locked" } as WorkDayPlan);
    expect(screen.queryByRole("button", { name: "Mời thêm" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xác nhận thay" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mời lại" })).toBeNull();
    expect(screen.getByRole("button", { name: "Gỡ Lan" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Lịch đã chốt");
  });

  it("hides every action once the plan is over, and the payment unless the plan allows it", () => {
    renderTab({ ...base, status: "Completed" } as WorkDayPlan);
    expect(screen.queryByRole("button", { name: "Xác nhận thay" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mời thêm" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm người ngoài" })).toBeNull();
    cleanup();
    renderTab({ ...base, allowed: { ...base.allowed, canPayOutsiders: false } } as WorkDayPlan);
    expect(screen.queryByRole("button", { name: "Thanh toán thuê ngoài" })).toBeNull();
  });
});
