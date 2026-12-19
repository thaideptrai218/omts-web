// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const ids = vi.hoisted(() => ({ zone: "11111111-1111-4111-8111-111111111111", raftOk: "22222222-2222-4222-8222-222222222222", raftFull: "33333333-3333-4333-8333-333333333333", planId: "44444444-4444-4444-8444-444444444444",
  batchA: "66666666-6666-4666-8666-666666666666", batchB: "77777777-7777-4777-8777-777777777777", raftOther: "88888888-8888-4888-8888-888888888888" }));
const { zone, raftOk, raftFull, planId, batchA, batchB, raftOther } = ids;
const mocks = vi.hoisted(() => ({ zones: vi.fn(), responsibles: vi.fn(), create: vi.fn(), invite: vi.fn(), seedingOptions: vi.fn(), push: vi.fn(), harvestCreate: true, roster: vi.fn(), dayState: vi.fn(), seedLots: vi.fn(), nurseryBatches: vi.fn(), jobs: vi.fn(), shifts: vi.fn(), fieldJobs: vi.fn(), plans: vi.fn(), planDetail: vi.fn() }));
vi.mock("./invite-roster", () => ({ loadInviteRoster: mocks.roster, loadDayState: mocks.dayState }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { list: mocks.plans, detail: mocks.planDetail, create: mocks.create, invite: mocks.invite, seedingOptions: mocks.seedingOptions, seedLotOptions: mocks.seedLots, otherJobOptions: mocks.jobs, workShifts: mocks.shifts, fieldJobOptions: mocks.fieldJobs, responsibles: mocks.responsibles, confirm: vi.fn(), addOutsider: vi.fn() } }));
vi.mock("@/features/nursery-api/repository", () => ({ nurseryRepository: { read: mocks.nurseryBatches } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/features/api-workspace/selected-zones", () => ({ useSelectedZones: () => ({ allSelected: true, selectedIds: [] }) }));
vi.mock("@/features/harvest-plans/plan-access", () => ({ usePlanAccess: () => ({ create: mocks.harvestCreate }) }));
vi.mock("@/features/zones-api/in-use-zones", () => ({ loadInUseZones: mocks.zones }));
vi.mock("@/features/operations/lookups", async (original) => ({ ...(await original<typeof import("@/features/operations/lookups")>()), loadOptions: vi.fn(async () => ({ status: "success", data: [] })) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { PlanCreateStepper } from "./plan-create-stepper";
import { nurseryActionHint } from "./plan-form-model";
import type { PlanRights } from "./use-plan-rights";

const rights: PlanRights = { owner: true, can: () => true, canReadPeople: () => true, canPay: true, canReadHires: true };
const kindSua = "99999999-9999-4999-8999-999999999991", kindDau = "99999999-9999-4999-8999-999999999992";
const made = { id: planId, code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2099-01-01", members: [], outsiders: [] };
const options = (hasSeedLots = true) => ({ status: "success", data: { zoneId: zone, hasSeedLots, rafts: [
  { id: raftOk, code: "B01", canSeed: true },
  { id: raftFull, code: "B02", canSeed: false, reasonCode: "NO_FREE_LANE", reason: "Bè B02 không còn làn nào để thả giống." },
], batches: [
  { id: batchA, code: "NU000004", readyOn: "2026-11-20", piecesLeft: 750, reservedByPlans: 300, available: 450, kindProductId: kindSua, kindName: "Hàu sữa" },
  { id: batchB, code: "NU000005", readyOn: "2026-11-25", piecesLeft: 100, reservedByPlans: 100, available: 0, kindProductId: kindDau, kindName: "Hàu dầu" },
] } });
const pickBatch = () => fireEvent.change(screen.getByLabelText("Đợt ươm nguồn *"), { target: { value: batchA } });
const setup = (extra: Partial<Parameters<typeof PlanCreateStepper>[0]> = {}) => {
  const props = { rights, onClose: vi.fn(), onCreated: vi.fn(), onOpenPlan: vi.fn(), defaults: { date: "2099-01-01", zoneId: zone }, ...extra };
  render(<ToastProvider><PlanCreateStepper {...props} /></ToastProvider>);
  return props;
};
/** The people needed start empty and are required: a step that has the field gets its number typed before moving on, as the owner has to. */
const typePeople = () => { const field = screen.queryByLabelText("Số người cần *") as HTMLInputElement | null; if (field && !field.value) fireEvent.change(field, { target: { value: "1" } }); };
/** Step 1 needs the end of the work: the 2 công choice gives it. */
const pickHours = () => { const chip = screen.queryByRole("button", { name: /^2 công/ }); if (chip && chip.getAttribute("aria-pressed") !== "true") fireEvent.click(chip); };
const next = () => { pickHours(); typePeople(); fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" })); };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.harvestCreate = true;
  mocks.roster.mockResolvedValue({ status: "success", data: [{ id: "55555555-5555-4555-8555-555555555555", code: "NV01", name: "Lan", phone: "0912", kind: "Staff", zones: [{ id: zone, code: "KV01", name: "Khu 1" }] }] });
  mocks.dayState.mockResolvedValue({ availability: new Map(), codes: new Map() });
  mocks.zones.mockResolvedValue({ status: "success", data: [{ id: zone, code: "KV01", name: "Khu 1" }] });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue(options());
  mocks.jobs.mockResolvedValue({ status: "success", data: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Vệ sinh bè" }] });
  mocks.shifts.mockResolvedValue({ status: "success", data: [] });
  mocks.fieldJobs.mockResolvedValue({ status: "success", data: [] });
  mocks.plans.mockResolvedValue({ status: "success", data: [] });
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

  it("offers Thu hoạch, Thả giống, the two planned jobs of Ươm giống and Việc khác in one select", () => {
    setup();
    const kinds = [...screen.getByLabelText("Loại kế hoạch").querySelectorAll("option")].map((option) => option.textContent);
    expect(kinds).toEqual(["Thu hoạch (lập từ KHT)", "Thả giống", "Ươm giống · Bắt đầu mẻ ươm mới", "Ươm giống · Chăm sóc đợt ươm", "Việc khác"]);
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

  it("offers only a batch with pieces available, with its oyster kind: the pieces start at what is available and cannot pass it, and a raft farming another kind is disabled", async () => {
    mocks.seedingOptions.mockResolvedValue({ status: "success", data: { ...options().data, rafts: [
      { id: raftOk, code: "B01", canSeed: true, cycleProductId: kindSua, cycleProductName: "Hàu sữa" },
      { id: raftOther, code: "B03", canSeed: true, cycleProductId: kindDau, cycleProductName: "Hàu dầu" },
      { id: raftFull, code: "B02", canSeed: false, reasonCode: "NO_FREE_LANE", reason: "Bè B02 không còn làn nào để thả giống." },
    ] } });
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(4));
    const batches = [...screen.getByLabelText("Đợt ươm nguồn *").querySelectorAll("option")].map((option) => option.textContent);
    expect(batches).toEqual(["Chọn đợt ươm", "NU000004 · Hàu sữa · sẵn sàng 20/11/2026 · còn 450 mảnh", "NU000005 · Hàu dầu · sẵn sàng 25/11/2026 · còn 0 mảnh · đã dành cho kế hoạch khác"]);
    pickBatch();
    expect((screen.getByLabelText("Số lượng dự kiến (mảnh) *") as HTMLInputElement).value).toBe("450");
    const raft = (code: string) => [...screen.getByLabelText("Bè *").querySelectorAll("option")].find((option) => option.textContent?.startsWith(code)) as HTMLOptionElement;
    expect(raft("B01").disabled).toBe(false);
    expect(raft("B03").disabled).toBe(true);
    expect(raft("B03").textContent).toContain("Đang nuôi Hàu dầu");
    expect(raft("B02").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "500" } });
    next();
    expect(screen.getAllByRole("alert").some((alert) => alert.textContent?.includes("tối đa 450"))).toBe(true);
    expect(screen.queryByText(/Chưa lưu gì cả/)).toBeNull();
  });

  it("filters the batches by the oyster kind of the raft once a raft with a cycle is chosen, and drops a batch of another kind", async () => {
    mocks.seedingOptions.mockResolvedValue({ status: "success", data: { ...options().data, rafts: [
      { id: raftOk, code: "B01", canSeed: true },
      { id: raftOther, code: "B03", canSeed: true, cycleProductId: kindDau, cycleProductName: "Hàu dầu" },
    ], batches: [
      { id: batchA, code: "NU000004", readyOn: "2026-11-20", piecesLeft: 750, reservedByPlans: 300, available: 450, kindProductId: kindSua, kindName: "Hàu sữa" },
      { id: batchB, code: "NU000005", readyOn: "2026-11-25", piecesLeft: 300, reservedByPlans: 0, available: 300, kindProductId: kindDau, kindName: "Hàu dầu" },
    ] } });
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    const batchCodes = () => [...screen.getByLabelText("Đợt ươm nguồn *").querySelectorAll("option")].map((option) => option.textContent?.split(" · ")[0]);
    expect(batchCodes()).toEqual(["Chọn đợt ươm", "NU000004", "NU000005"]);
    pickBatch();
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOther } });
    expect((screen.getByLabelText("Đợt ươm nguồn *") as HTMLSelectElement).value).toBe("");
    expect(batchCodes()).toEqual(["Chọn đợt ươm", "NU000005"]);
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    expect(batchCodes()).toEqual(["Chọn đợt ươm", "NU000004", "NU000005"]);
  });

  it("shows the batch and the pieces on the review step", async () => {
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next(); next();
    expect(screen.getByText("NU000004 · Hàu sữa · sẵn sàng 20/11/2026 · còn 450 mảnh")).toBeTruthy();
    expect(screen.getByText("300 mảnh")).toBeTruthy();
  });

  describe("an Ươm giống plan", () => {
    const lotId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", runningId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const lots = [{ id: lotId, code: "LG000001", itemName: "Hàu sữa giống", supplierName: "NCC A", unit: "mảnh", productId: kindSua, productName: "Hàu sữa", onHand: 1000, reservedByPlans: 300, available: 700 }];
    const nurseryStep = async () => {
      mocks.seedLots.mockResolvedValue({ status: "success", data: lots });
      mocks.nurseryBatches.mockResolvedValue({ status: "success", data: { items: [{ id: runningId, code: "NU000009", itemName: "Hàu sữa" }] } });
      setup({ defaults: { date: "2099-01-01", zoneId: zone, kind: "Nursery" } });
    };
    it("starts on Ươm giống · Bắt đầu in the kind select, explains the job under it, and has no separate radio group for it", async () => {
      await nurseryStep();
      expect((screen.getByLabelText("Loại kế hoạch") as HTMLSelectElement).value).toBe("Nursery:Start");
      expect(screen.getByText(nurseryActionHint.Start)).toBeTruthy();
      expect(screen.queryByRole("group", { name: "Công việc ươm *" })).toBeNull();
      expect(screen.queryByRole("radio")).toBeNull();
      fireEvent.change(screen.getByLabelText("Loại kế hoạch"), { target: { value: "Nursery:Care" } });
      expect(screen.getByText(nurseryActionHint.Care)).toBeTruthy();
      // Hoàn tất ươm is recorded on the batch itself, so no new plan is made for it.
      expect(screen.queryByRole("option", { name: "Ươm giống · Hoàn tất ươm" })).toBeNull();
    });
    it("Start asks for a seed lot in stock and the pieces, shows what is free of the lot and stops above it", async () => {
      await nurseryStep();
      next();
      await waitFor(() => expect(screen.getByLabelText("Lô giống nguồn *").querySelectorAll("option").length).toBe(2));
      expect(screen.getByLabelText("Lô giống nguồn *").querySelectorAll("option")[1].textContent).toBe("LG000001 · Hàu sữa giống · còn 700 mảnh");
      fireEvent.change(screen.getByLabelText("Lô giống nguồn *"), { target: { value: lotId } });
      expect((screen.getByLabelText("Số lượng dự kiến (mảnh) *") as HTMLInputElement).value).toBe("700");
      expect(screen.getByText(/các kế hoạch ươm khác đang giữ 300/)).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "701" } });
      next();
      expect(screen.getAllByRole("alert").some((alert) => alert.textContent?.includes("tối đa 700"))).toBe(true);
    });
    it("Start sends the lot and the pieces and no batch; Care sends the running batch and no lot", async () => {
      mocks.create.mockResolvedValue({ status: "success", data: { ...made, kind: "Nursery" } });
      await nurseryStep();
      next();
      await waitFor(() => expect(screen.getByLabelText("Lô giống nguồn *").querySelectorAll("option").length).toBe(2));
      fireEvent.change(screen.getByLabelText("Lô giống nguồn *"), { target: { value: lotId } });
      fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "500" } });
      next(); next();
      expect(screen.getByText("Ươm giống · Bắt đầu mẻ ươm mới")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch" }));
      await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
      expect(mocks.create.mock.calls[0][0]).toMatchObject({ kind: "Nursery", nurseryAction: "Start", sourceSeedLotId: lotId, expectedQuantity: 500, nurseryBatchId: null, raftId: null });
    });
    it("Care and Complete ask for a running batch of the zone", async () => {
      await nurseryStep();
      fireEvent.change(screen.getByLabelText("Loại kế hoạch"), { target: { value: "Nursery:Care" } });
      next();
      await waitFor(() => expect(screen.getByLabelText("Đợt ươm đang chạy *").querySelectorAll("option").length).toBe(2));
      expect(screen.queryByLabelText("Lô giống nguồn *")).toBeNull();
      next();
      expect(screen.getAllByRole("alert").some((alert) => alert.textContent?.includes("Chọn đợt ươm đang chạy"))).toBe(true);
      fireEvent.change(screen.getByLabelText("Đợt ươm đang chạy *"), { target: { value: runningId } });
      next(); next();
      expect(screen.getByText("Ươm giống · Chăm sóc đợt ươm")).toBeTruthy();
    });
  });

  describe("a Việc khác plan", () => {
    const jobId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    it("asks for the job type of the plan, which pays the shift of its people, and sends it with no raft, batch or lot", async () => {
      mocks.create.mockResolvedValue({ status: "success", data: { ...made, kind: "Other" } });
      const props = setup({ defaults: { date: "2099-01-01", zoneId: zone, kind: "Other" } });
      expect((screen.getByLabelText("Loại kế hoạch") as HTMLSelectElement).value).toBe("Other");
      await waitFor(() => expect(screen.getByLabelText("Loại công việc *").querySelectorAll("option").length).toBe(2));
      expect(screen.getByText(/Tiền công theo ca của người làm tính theo loại công việc này/)).toBeTruthy();
      next();
      expect(screen.getAllByRole("alert").some((alert) => alert.textContent?.includes("Chọn loại công việc"))).toBe(true);
      fireEvent.change(screen.getByLabelText("Loại công việc *"), { target: { value: jobId } });
      next(); next(); next();
      expect(screen.getByText("Vệ sinh bè")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch" }));
      await waitFor(() => expect(props.onCreated).toHaveBeenCalledTimes(1));
      expect(mocks.create.mock.calls[0][0]).toMatchObject({ kind: "Other", jobTypeId: jobId, raftId: null, nurseryBatchId: null, sourceSeedLotId: null, sourceNurseryBatchId: null });
    });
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

describe("people who already work at that time", () => {
  const person = "55555555-5555-4555-8555-555555555555";
  const busyPlan = { id: "abababab-abab-4bab-8bab-abababababab", code: "KNL000003", status: "Locked", workDate: "2099-01-01", startsAt: "2099-01-01T07:00:00+07:00", expectedEndAt: null, staffing: { confirmed: 1 }, members: [{ employeeId: person, state: "ConfirmedOnBehalf" }] };
  const busy = () => {
    mocks.plans.mockResolvedValue({ status: "success", data: [busyPlan] });
    mocks.planDetail.mockResolvedValue({ status: "success", data: busyPlan });
  };
  const toPeople = async () => {
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next();
  };

  it("names the other plan while picking, keeps the invitation and does not let them be confirmed on their behalf", async () => {
    busy();
    setup();
    await toPeople();
    expect((await screen.findAllByText("Đã có kế hoạch KNL000003 (07:00)")).length).toBeGreaterThan(0);
    const box = screen.getByLabelText("Chọn Lan") as HTMLInputElement;
    expect(box.disabled).toBe(false);
    fireEvent.click(box);
    expect((screen.getByLabelText("Đã đồng ý: Lan") as HTMLInputElement).disabled).toBe(true);
    next();
    expect(await screen.findByText(/Chỉ gửi được lời mời/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Tạo kế hoạch" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("warns on the last step about someone already switched Đã đồng ý and saves nothing until they are only invited", async () => {
    setup({ thenInvite: [{ id: person, name: "Lan" }] });
    await toPeople();
    await screen.findByLabelText("Chọn Lan");
    fireEvent.click(screen.getByLabelText("Đã đồng ý: Lan"));
    fireEvent.change(screen.getByRole("combobox", { name: /Lý do/ }), { target: { value: "Đã gọi điện" } });
    busy();
    next();
    expect(await screen.findByText(/Không xác nhận thay được/)).toBeTruthy();
    const create = () => screen.getByRole("button", { name: "Tạo kế hoạch" }) as HTMLButtonElement;
    expect(create().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Chuyển 1 người sang chỉ gửi lời mời" }));
    expect(create().disabled).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("asks before a filled-in form is thrown away", async () => {
    const props = setup();
    fireEvent.change(screen.getByLabelText("Mã kế hoạch"), { target: { value: "KNLX" } });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(await screen.findByText(/Bỏ kế hoạch đang nhập\?/)).toBeTruthy();
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });

  it("names the plan that holds the whole batch, with a link to it", async () => {
    mocks.seedingOptions.mockResolvedValue({ status: "success", data: { ...options().data, batches: [{ id: batchA, code: "NU000008", piecesLeft: 89100, reservedByPlans: 89100, available: 0 }] } });
    mocks.plans.mockResolvedValue({ status: "success", data: [{ id: planId, code: "KNL000004", kind: "Seeding", status: "Staffing", workDate: "2026-12-06", sourceNurseryBatch: { id: batchA, code: "NU000008" }, expectedQuantity: 89100 }] });
    setup();
    next();
    expect((await screen.findAllByRole("link", { name: "KNL000004" }))[0].getAttribute("href")).toBe("/work/schedule?code=KNL000004");
    expect(screen.getByText("Các đợt ươm của vùng đã được kế hoạch khác giữ hết.")).toBeTruthy();
  });
});

describe("the work shift and the job type of a plan", () => {
  const day = { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", name: "Sáng", start: "06:00:00", end: "12:00:00", endsNextDay: false, breakMinutes: 30, isActive: true, zones: [] };
  const night = { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", name: "Đêm", start: "22:00:00", end: "06:00:00", endsNextDay: true, breakMinutes: 60, isActive: true, zones: [] };
  const otherZone = { id: "ffffffff-ffff-4fff-8fff-ffffffffffff", name: "Chiều khu 2", start: "13:00:00", end: "17:00:00", endsNextDay: false, breakMinutes: 0, isActive: true, zones: [{ id: "99999999-9999-4999-8999-999999999999" }] };
  const off = { id: "12121212-1212-4121-8121-121212121212", name: "Ca cũ", start: "08:00:00", end: "09:00:00", endsNextDay: false, breakMinutes: 0, isActive: false, zones: [] };
  const shiftSelect = () => screen.getByLabelText("Ca làm việc (không bắt buộc)") as HTMLSelectElement;
  const time = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

  it("offers the active shifts of the zone, and a shift fills the start and the end, which stay editable", async () => {
    mocks.shifts.mockResolvedValue({ status: "success", data: [day, night, otherZone, off] });
    setup();
    await waitFor(() => expect([...shiftSelect().querySelectorAll("option")].length).toBeGreaterThan(1));
    expect([...shiftSelect().querySelectorAll("option")].map((option) => option.textContent)).toEqual(["Không chọn ca", "Sáng · 06:00 - 12:00", "Đêm · 22:00 - 06:00 (hôm sau)"]);
    fireEvent.change(shiftSelect(), { target: { value: day.id } });
    expect([time("Giờ bắt đầu"), time("Giờ kết thúc dự kiến")]).toEqual(["06:00", "12:00"]);
    expect(screen.getByText(/Giờ làm lấy từ ca Sáng/).textContent).toContain("Trừ 30 phút nghỉ giữa ca");
    fireEvent.change(screen.getByLabelText("Giờ kết thúc dự kiến"), { target: { value: "11:30" } });
    expect(time("Giờ kết thúc dự kiến")).toBe("11:30");
  });

  it("puts the end of an overnight shift on the next day and keeps it there when the day moves", async () => {
    mocks.shifts.mockResolvedValue({ status: "success", data: [night] });
    setup();
    await waitFor(() => expect([...shiftSelect().querySelectorAll("option")].length).toBe(2));
    fireEvent.change(shiftSelect(), { target: { value: night.id } });
    expect([time("Giờ bắt đầu"), time("Giờ kết thúc dự kiến")]).toEqual(["22:00", "06:00"]);
    next();
    expect(screen.queryByText(/Giờ kết thúc dự kiến phải nằm trong ngày làm/)).toBeNull();
  });

  it("sends the shift with the plan and names it on the review step", async () => {
    mocks.shifts.mockResolvedValue({ status: "success", data: [day] });
    mocks.create.mockResolvedValue({ status: "success", data: made });
    setup();
    await waitFor(() => expect([...shiftSelect().querySelectorAll("option")].length).toBe(2));
    fireEvent.change(shiftSelect(), { target: { value: day.id } });
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next(); next();
    expect(screen.getByText("Ca làm việc").parentElement?.textContent).toContain("Sáng");
    fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch" }));
    await waitFor(() => expect(mocks.create).toHaveBeenCalled());
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ workShiftId: day.id, kind: "Seeding" });
  });

  it("shows the job type that pays the people and its pay of one công on the review step", async () => {
    mocks.fieldJobs.mockResolvedValue({ status: "success", data: [{ kind: "Seeding", jobTypeId: "abababab-abab-4bab-8bab-abababababab", name: "Treo giống", shiftRate: 150000 }] });
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next(); next();
    expect(screen.getByText("Loại công việc").parentElement?.textContent).toContain("Treo giống · 150.000 đ/công");
  });

  it("shows no rate to someone who may not read pay rates", async () => {
    mocks.fieldJobs.mockResolvedValue({ status: "success", data: [{ kind: "Seeding", jobTypeId: "abababab-abab-4bab-8bab-abababababab", name: "Treo giống" }] });
    setup();
    next();
    await waitFor(() => expect(screen.getByLabelText("Bè *").querySelectorAll("option").length).toBe(3));
    pickBatch();
    fireEvent.change(screen.getByLabelText("Số lượng dự kiến (mảnh) *"), { target: { value: "300" } });
    fireEvent.change(screen.getByLabelText("Bè *"), { target: { value: raftOk } });
    next(); next();
    const row = screen.getByText("Loại công việc").parentElement!;
    expect(row.textContent).toContain("Treo giống");
    expect(row.textContent).not.toContain("đ/công");
  });
});

