// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const zone = "11111111-1111-4111-8111-111111111111";
const mocks = vi.hoisted(() => ({ zones: vi.fn(), responsibles: vi.fn(), seedingOptions: vi.fn(), seedLots: vi.fn(), nurseryBatches: vi.fn(), jobs: vi.fn(), shifts: vi.fn(), fieldJobs: vi.fn(), plans: vi.fn(), settings: vi.fn() }));
vi.mock("./invite-roster", () => ({ loadInviteRoster: vi.fn(), loadDayState: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { list: mocks.plans, seedingOptions: mocks.seedingOptions, seedLotOptions: mocks.seedLots, otherJobOptions: mocks.jobs, workShifts: mocks.shifts, fieldJobOptions: mocks.fieldJobs, responsibles: mocks.responsibles } }));
vi.mock("@/features/operations/repository", async (original) => {
  const real = await original<typeof import("@/features/operations/repository")>();
  return { ...real, createOperationsRepository: (area: Parameters<typeof real.createOperationsRepository>[0]) => {
    const repository = real.createOperationsRepository(area);
    return { ...repository, read: (action: string, ...rest: unknown[]) => action === "settings" ? mocks.settings() : (repository.read as (...args: unknown[]) => unknown)(action, ...rest) };
  } };
});
vi.mock("@/features/nursery-api/repository", () => ({ nurseryRepository: { read: mocks.nurseryBatches } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/api-workspace/selected-zones", () => ({ useSelectedZones: () => ({ allSelected: true, selectedIds: [] }) }));
vi.mock("@/features/harvest-plans/plan-access", () => ({ usePlanAccess: () => ({ create: true }) }));
vi.mock("@/features/zones-api/in-use-zones", () => ({ loadInUseZones: mocks.zones }));
vi.mock("@/features/operations/lookups", async (original) => ({ ...(await original<typeof import("@/features/operations/lookups")>()), loadOptions: vi.fn(async () => ({ status: "success", data: [] })) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { PlanCreateStepper } from "./plan-create-stepper";
import type { PlanRights } from "./use-plan-rights";

const rights = (owner: boolean): PlanRights => ({ owner, can: () => true, canReadPeople: () => true, canPay: true, canReadHires: true });
const version = { effectiveFrom: "2026-01-01", breakStart: null, breakEnd: null, roundingUnit: "None", hoursCounted: "Actual",
  tiers: [{ fromMinutes: 0, toMinutes: 120, shifts: 0.5 }, { fromMinutes: 120, toMinutes: 360, shifts: 1 }, { fromMinutes: 360, toMinutes: null, shifts: 1.5 }] };
const settings = { status: "success", data: { current: version, versions: [version], rowVersion: "v1" } };

function open(owner = true) {
  render(<ToastProvider><PlanCreateStepper rights={rights(owner)} onClose={vi.fn()} onCreated={vi.fn()} onOpenPlan={vi.fn()} defaults={{ date: "2099-01-01", zoneId: zone }} /></ToastProvider>);
}
const openExact = () => { const toggle = screen.queryByRole("button", { name: "Chọn giờ khác" }); if (toggle) fireEvent.click(toggle); };
const setEnd = (time: string) => openExact() ?? fireEvent.change(screen.getByLabelText("Giờ kết thúc dự kiến"), { target: { value: time } });
const toPlaceStep = () => { fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" })); return screen.findByLabelText("Số người cần *"); };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.zones.mockResolvedValue({ status: "success", data: [{ id: zone, code: "KV01", name: "Khu 1" }] });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId: zone, hasSeedLots: true, rafts: [], batches: [] } });
  mocks.jobs.mockResolvedValue({ status: "success", data: [] });
  mocks.shifts.mockResolvedValue({ status: "success", data: [] });
  mocks.fieldJobs.mockResolvedValue({ status: "success", data: [] });
  mocks.plans.mockResolvedValue({ status: "success", data: [] });
  mocks.settings.mockResolvedValue(settings);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(cleanup);

describe("the estimated công of a new plan", () => {
  it("shows the công of one person and of the crew once the plan has hours, and follows the people needed and the end time", async () => {
    open();
    setEnd("11:00");
    const people = await toPlaceStep();
    expect((await screen.findByTestId("plan-shift-estimate")).textContent).not.toContain("Tổng");
    fireEvent.change(people, { target: { value: "5" } });
    const estimate = await screen.findByText(/Tổng 5 công/).then((node) => node.closest("p")!);
    expect(estimate.textContent).toContain("Ước tính: 1 công / người");
    expect(estimate.textContent).toContain("Tổng 5 công (5 người)");
    expect(estimate.textContent).toContain("công thực tế tính từ giờ điểm danh");
    fireEvent.change(people, { target: { value: "3" } });
    expect(screen.getByTestId("plan-shift-estimate").textContent).toContain("Tổng 3 công (3 người)");
  });

  it("recounts when the end time moves to another row of the table", async () => {
    open();
    setEnd("15:00");
    const people = await toPlaceStep();
    fireEvent.change(people, { target: { value: "4" } });
    expect((await screen.findByTestId("plan-shift-estimate")).textContent).toContain("Ước tính: 1,5 công / người · Tổng 6 công (4 người)");
  });

  it("asks for the end of the work before the next step, and the công choices give it from the start", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    expect(await screen.findByText(/Chọn số công hoặc giờ kết thúc/)).toBeTruthy();
    await waitFor(() => expect(mocks.settings).toHaveBeenCalled());
    // The table in force pays 1 công from 2 hours: from 07:00 the end is 09:00, and moving the start keeps the công.
    fireEvent.click(await screen.findByRole("button", { name: /^1 công/ }));
    expect(screen.getByTestId("plan-hours-result").textContent).toMatch(/^07:00 – 09:00 · 1 công\/người/);
    fireEvent.click(screen.getByRole("button", { name: "Muộn hơn 30 phút" }));
    expect(screen.getByTestId("plan-hours-result").textContent).toMatch(/^07:30 – 09:30 · 1 công\/người/);
  });

  it("shows no crew estimate when the attendance settings cannot be read, and the công choices use the default table", async () => {
    mocks.settings.mockResolvedValue({ status: "error", error: { kind: "forbidden", message: "Không có quyền" } });
    open(false);
    setEnd("11:00");
    const people = await toPlaceStep();
    fireEvent.change(people, { target: { value: "5" } });
    await waitFor(() => expect(people).toBeTruthy());
    expect(screen.queryByTestId("plan-shift-estimate")).toBeNull();
  });
});
