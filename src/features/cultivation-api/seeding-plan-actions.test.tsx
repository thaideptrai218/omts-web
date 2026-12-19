// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ plans: vi.fn(), identity: { subjectType: "CooperativeOwner" } as { subjectType: string }, grants: [] as unknown[], readOnly: false }));
vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: ({ planId, defaults, onChanged, onClose }: { planId?: string; defaults?: { kind?: string; zoneId?: string; raftId?: string }; onChanged?(): void; onClose(): void }) =>
  <div role="dialog" aria-label="Kế hoạch ngày làm"><p>{planId ?? "mới"} · {defaults?.kind} · {defaults?.zoneId} · {defaults?.raftId ?? "không bè"}</p><button type="button" onClick={onChanged}>Lưu</button><button type="button" onClick={onClose}>Đóng</button></div> }));
vi.mock("@/features/work-day-plans/repository", async original => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: { list: mocks.plans } }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: mocks.identity, permissions: { functionPermissions: mocks.grants } }) }));
vi.mock("@/features/farming-management/read-only-zones", () => ({ useZoneActionBlocked: () => () => mocks.readOnly }));
import { RaftSeedingPlanAction, SeedingPlanToolbarButton } from "./seeding-plan-actions";

const zone = "5a92b32d-2901-4560-9237-350be750cb10", raft = "5a92b32d-2901-4560-9237-350be750cb13";
const seedingPlan = { id: "plan-20", code: "KNL000020", kind: "Seeding", status: "Ready", workDate: "2099-01-01", raft: { id: raft, code: "QA-RAFT" } };

beforeEach(() => { mocks.plans.mockResolvedValue({ status: "success", data: [] }); mocks.identity = { subjectType: "CooperativeOwner" }; mocks.grants = []; mocks.readOnly = false; });
afterEach(() => cleanup());

describe("Thả giống plan buttons", () => {
  it("the toolbar button opens a new Seeding plan in the chosen zone and refreshes once after a write", async () => {
    const onChanged = vi.fn();
    render(<SeedingPlanToolbarButton zoneId={zone} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "+ Lập kế hoạch thả giống" }));
    const dialog = await screen.findByRole("dialog", { name: "Kế hoạch ngày làm" });
    expect(within(dialog).getByText(`mới · Seeding · ${zone} · không bè`)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(onChanged).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("is hidden for an account without the right to create plans and for a read-only zone", () => {
    mocks.identity = { subjectType: "Staff" };
    const { unmount } = render(<SeedingPlanToolbarButton zoneId={zone} onChanged={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "+ Lập kế hoạch thả giống" })).toBeNull();
    unmount();
    mocks.identity = { subjectType: "CooperativeOwner" }; mocks.readOnly = true;
    render(<SeedingPlanToolbarButton zoneId={zone} onChanged={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "+ Lập kế hoạch thả giống" })).toBeNull();
  });
  it("the raft button opens the plan with the zone and raft filled in", async () => {
    render(<RaftSeedingPlanAction raftId={raft} zoneId={zone} />);
    fireEvent.click(await screen.findByRole("button", { name: "Lập kế hoạch thả giống" }));
    expect(within(await screen.findByRole("dialog", { name: "Kế hoạch ngày làm" })).getByText(`mới · Seeding · ${zone} · ${raft}`)).toBeTruthy();
  });
  it("shows the raft's open plan as a chip that opens it, instead of the button", async () => {
    mocks.plans.mockResolvedValue({ status: "success", data: [seedingPlan, { ...seedingPlan, id: "plan-21", code: "KNL000021", status: "Completed" }] });
    render(<RaftSeedingPlanAction raftId={raft} zoneId={zone} />);
    fireEvent.click(await screen.findByRole("button", { name: "KNL000020 · Đủ người" }));
    expect(within(await screen.findByRole("dialog", { name: "Kế hoạch ngày làm" })).getByText(new RegExp(`^plan-20 · Seeding · ${zone}`))).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lập kế hoạch thả giống" })).toBeNull();
  });
  it("is hidden when the raft is out of use (no plan to show), and a raft without a cycle still gets it", async () => {
    const { unmount } = render(<RaftSeedingPlanAction raftId={raft} zoneId={zone} raftInUse={false} />);
    await waitFor(() => expect(mocks.plans).toHaveBeenCalled());
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    render(<RaftSeedingPlanAction raftId={raft} zoneId={zone} />);
    expect(await screen.findByRole("button", { name: "Lập kế hoạch thả giống" })).toBeTruthy();
  });
});
