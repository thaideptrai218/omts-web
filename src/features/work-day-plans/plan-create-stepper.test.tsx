// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const ids = vi.hoisted(() => ({ zone: "11111111-1111-4111-8111-111111111111", raftOk: "22222222-2222-4222-8222-222222222222", raftFull: "33333333-3333-4333-8333-333333333333", planId: "44444444-4444-4444-8444-444444444444",
  batchA: "66666666-6666-4666-8666-666666666666", batchB: "77777777-7777-4777-8777-777777777777", raftOther: "88888888-8888-4888-8888-888888888888" }));
const { zone, raftOk, raftFull, planId, batchA, batchB, raftOther } = ids;
const mocks = vi.hoisted(() => ({ zones: vi.fn(), responsibles: vi.fn(), create: vi.fn(), invite: vi.fn(), seedingOptions: vi.fn(), push: vi.fn(), harvestCreate: true, roster: vi.fn(), dayState: vi.fn() }));
vi.mock("./invite-roster", () => ({ loadInviteRoster: mocks.roster, loadDayState: mocks.dayState }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { create: mocks.create, invite: mocks.invite, seedingOptions: mocks.seedingOptions, responsibles: mocks.responsibles, confirm: vi.fn(), addOutsider: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/features/api-workspace/selected-zones", () => ({ useSelectedZones: () => ({ allSelected: true, selectedIds: [] }) }));
vi.mock("@/features/harvest-plans/plan-access", () => ({ usePlanAccess: () => ({ create: mocks.harvestCreate }) }));
vi.mock("@/features/zones-api/in-use-zones", () => ({ loadInUseZones: mocks.zones }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { PlanCreateStepper } from "./plan-create-stepper";
import type { PlanRights } from "./use-plan-rights";

const rights: PlanRights = { owner: true, can: () => true, canReadPeople: () => true, canPay: true, canReadHires: true };
const made = { id: planId, code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2099-01-01", members: [], outsiders: [] };
const options = (hasSeedLots = true) => ({ status: "success", data: { zoneId: zone, hasSeedLots, rafts: [
  { id: raftOk, code: "B01", canSeed: true },
  { id: raftFull, code: "B02", canSeed: false, reasonCode: "NO_FREE_LANE", reason: "Bè B02 không còn làn nào để thả giống." },
], batches: [
  { id: batchA, code: "NU000004", readyOn: "2026-11-20", piecesLeft: 750, reservedByPlans: 300, available: 450 },
  { id: batchB, code: "NU000005", readyOn: "2026-11-25", piecesLeft: 100, reservedByPlans: 100, available: 0 },
] } });
const pickBatch = () => fireEvent.change(screen.getByLabelText("Đợt ươm nguồn *"), { target: { value: batchA } });
const setup = (extra: Partial<Parameters<typeof PlanCreateStepper>[0]> = {}) => {
  const props = { rights, onClose: vi.fn(), onCreated: vi.fn(), onOpenPlan: vi.fn(), defaults: { date: "2099-01-01", zoneId: zone }, ...extra };
  render(<ToastProvider><PlanCreateStepper {...props} /></ToastProvider>);
  return props;
};
const next = () => fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.harvestCreate = true;
  mocks.roster.mockResolvedValue({ status: "success", data: [{ id: "55555555-5555-4555-8555-555555555555", code: "NV01", name: "Lan", phone: "0912", kind: "Staff", zones: [{ id: zone, code: "KV01", name: "Khu 1" }] }] });
  mocks.dayState.mockResolvedValue({ availability: new Map(), codes: new Map() });
  mocks.zones.mockResolvedValue({ status: "success", data: [{ id: zone, code: "KV01", name: "Khu 1" }] });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue(options());
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(cleanup);

describe("making a plan in steps", () => {
  it("replaces the form of a Thu hoạch plan with a note and a way to the KHT, on the chosen day", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Loại kế hoạch"), { target: { value: "Harvest" } });
    expect(screen.getByText(/Mỗi bè của kế hoạch thu hoạch tự có một kế hoạch ngày làm riêng/)).toBeTruthy();
    expect(screen.queryByLabelText("Mã kế hoạch")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tiếp tục" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch thu hoạch" }));
    expect(mocks.push).toHaveBeenCalledWith("/farming/harvest-plans/new?date=2099-01-01");
  });

  it("offers Thu hoạch, Ươm giống and Thả giống", () => {
    setup();
    const kinds = [...screen.getByLabelText("Loại kế hoạch").querySelectorAll("option")].map((option) => option.textContent);
    expect(kinds).toEqual(["Thu hoạch", "Ươm giống", "Thả giống"]);
  });

  it("lists only the rafts that can be seeded and blocks Next when the zone has no seed lot", async () => {
    mocks.seedingOptions.mockResolvedValue(options(false));
    setup();
    next();
    expect(await screen.findByText(/Vùng chưa có lô giống/)).toBeTruthy();
    next();
    expect(screen.getAllByRole("alert").some((alert) => alert.textContent?.includes("Vùng chưa có lô giống"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Tạo kế hoạch" })).toBeNull();
  });

  it("disables a raft with no free lane and shows its reason", async () => {
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    const blocked = [...screen.getByLabelText("Bè *").querySelectorAll("option")].find((option) => option.textContent?.includes("B02")) as HTMLOptionElement;
    expect(blocked.disabled).toBe(true);
    expect(blocked.textContent).toContain("không còn làn nào để thả giống");
  });

  it("asks for the source batch before the raft: only a batch with pieces available is offered, the pieces start at what is available and cannot pass it", async () => {
    mocks.seedingOptions.mockResolvedValue({ status: "success", data: { ...options().data, rafts: [
      { id: raftOk, code: "B01", canSeed: true, cycleBatchId: batchA, cycleBatchCode: "NU000004" },
      { id: raftOther, code: "B03", canSeed: true, cycleBatchId: batchB, cycleBatchCode: "NU000005" },
      { id: raftFull, code: "B02", canSeed: false, reasonCode: "NO_FREE_LANE", reason: "Bè B02 không còn làn nào để thả giống." },
    ] } });
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(4));
    expect((screen.getByLabelText("Bè *") as HTMLSelectElement).disabled).toBe(true);
    const batches = [...screen.getByLabelText("Đợt ươm nguồn *").querySelectorAll("option")].map((option) => option.textContent);
    expect(batches).toEqual(["Chọn đợt ươm", "NU000004 · sẵn sàng 20/11/2026 · còn 450 mảnh"]);
    pickBatch();
    expect((screen.getByLabelText("Số lượng dự kiến (mảnh) *") as HTMLInputElement).value).toBe("450");
    const raft = (code: string) => [...screen.getByLabelText("Bè *").querySelectorAll("option")].find((option) => option.textContent?.startsWith(code)) as HTMLOptionElement;
    expect(raft("B01").disabled).toBe(false);
    expect(raft("B03").disabled).toBe(true);
    expect(raft("B03").textContent).toContain("Đang nuôi từ đợt ươm NU000005");
    expect(raft("B02").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "500" } });
    next();
    expect(screen.getAllByRole("alert").some((alert) => alert.textContent?.includes("tối đa 450"))).toBe(true);
    expect(screen.queryByText(/Chưa lưu gì cả/)).toBeNull();
  });

  it("shows the batch and the pieces on the review step", async () => {
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next(); next();
    expect(screen.getByText("NU000004 · sẵn sàng 20/11/2026 · còn 450 mảnh")).toBeTruthy();
    expect(screen.getByText("300 mảnh")).toBeTruthy();
  });

  it("lets the owner go back, saves nothing before the last step, and keeps the plan when a later call fails", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: made });
    const props = setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next();
    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
    expect(screen.getByLabelText("Mã kế hoạch")).toBeTruthy();
    next(); next(); next();
    expect(screen.getByText(/Chưa lưu gì cả/)).toBeTruthy();
    expect(mocks.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch" }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ kind: "Seeding", raftId: raftOk, workDate: "2099-01-01", requiredPeople: 1, sourceNurseryBatchId: batchA, expectedQuantity: 450 });
    expect(props.onClose).toHaveBeenCalled();
  });

  it("starts on the raft of the raft screen, with the zone and Thả giống chosen, and sends that raft", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: made });
    const props = setup({ defaults: { date: "2099-01-01", zoneId: zone, raftId: raftOk, kind: "Seeding" } });
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    expect((screen.getByLabelText("Bè *") as HTMLSelectElement).value).toBe(raftOk);
    pickBatch();
    next(); next();
    fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch" }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalledTimes(1));
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ kind: "Seeding", raftId: raftOk, zoneId: zone });
  });

  it("stays open on the made plan with what failed, and Thử lại never makes a second plan", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: made });
    mocks.invite.mockResolvedValueOnce({ status: "rejected", httpStatus: 409, code: "MSG-GEN-09", problem: { message: "Không mời được ai lúc này." } });
    mocks.invite.mockResolvedValueOnce({ status: "success", data: made });
    const props = setup({ thenInvite: [{ id: "55555555-5555-4555-8555-555555555555", name: "Lan" }] });
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next(); next();
    fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch" }));
    expect(await screen.findByText("Không mời được ai lúc này.")).toBeTruthy();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Mở kế hoạch để xử lý" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.invite).toHaveBeenCalledTimes(2);
    expect(props.onCreated).toHaveBeenCalledTimes(1);
  });
});
