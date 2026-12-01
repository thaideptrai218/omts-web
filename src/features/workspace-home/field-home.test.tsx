// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { FunctionPermission } from "@/features/access/domain/function-permission";

const state = vi.hoisted(() => ({
  grants: [] as unknown[], selection: {} as Record<string, unknown>,
  list: vi.fn(), complete: vi.fn(), cancel: vi.fn(), sheet: vi.fn(), lots: vi.fn(), water: vi.fn(), notify: vi.fn(), confirm: vi.fn(), prompt: vi.fn(), record: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "Staff" }, permissions: { functionPermissions: state.grants } }) }));
vi.mock("@/features/api-workspace/selected-zones", () => ({ useSelectedZones: () => state.selection }));
vi.mock("@/features/operations/ui", async (original) => ({ ...(await original<typeof import("@/features/operations/ui")>()), businessToday: () => "2026-12-01" }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({
  ...(await original<typeof import("@/features/work-day-plans/repository")>()),
  planRepository: { list: state.list, complete: state.complete, cancel: state.cancel, detail: vi.fn() },
}));
vi.mock("@/features/attendance-sheet/repository", () => ({ sheetRepository: { sheet: state.sheet } }));
vi.mock("@/features/harvest-lots/repository", () => ({ lotRepository: { list: state.lots } }));
vi.mock("@/features/operations/water-measurement-shared", () => ({ waterRepository: { read: state.water } }));
vi.mock("@/features/work-day-plans/plan-record-tab", () => ({ usePlanRecord: (plan: unknown) => state.record(plan) }));
vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: (props: { planId?: string; startOn?: string; defaults?: { date?: string } }) => <div role="dialog" aria-label="Kế hoạch ngày làm">{props.planId ?? `new ${props.defaults?.date}`} {props.startOn}</div> }));
vi.mock("@/features/work-day-plans/invite-dialog", () => ({ InviteDialog: ({ plan }: { plan: { code: string } }) => <div role="dialog" aria-label="Mời thêm">{plan.code}</div> }));
vi.mock("@/features/work-day-plans/outsider-dialogs", () => ({ OutsiderFormDialog: ({ plan }: { plan: { code: string } }) => <div role="dialog" aria-label="Thuê ngoài">{plan.code}</div> }));
vi.mock("@/features/work-day-plans/plan-detail-view", () => ({
  usePlanDetail: (planId: string) => ({ plan: { id: planId, code: `KNL-${planId}` }, take: vi.fn(), loading: false, failed: false, error: undefined, reload: vi.fn() }),
}));
vi.mock("@/features/attendance-sheet/requests-dialog", () => ({ RequestsDialog: () => <div role="dialog" aria-label="Duyệt yêu cầu" /> }));
vi.mock("./field-today-blocks", () => ({ NurseryBlock: () => <section aria-label="Đợt ươm đang chạy" />, AssignedPlansBlock: () => <section aria-label="Kế hoạch thu hoạch đã chốt" /> }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: state.notify }) }));
vi.mock("@/components/ui/use-action-dialog", () => ({ useActionDialog: () => ({ confirm: state.confirm, prompt: state.prompt, dialog: null }) }));
import { FieldHome } from "./field-home";
import { fieldAccess } from "./home-blocks";

const zone = "11111111-1111-4111-8111-111111111111";
const zones = { kind: "zones", zoneIds: [zone] } as const;
const grant = (functionCode: string, actions: string[]): FunctionPermission[] => actions.map((action) => ({ functionCode, action: action as FunctionPermission["action"], scope: zones, dataScope: "AssignedZone" }));
const full = ["View", "Create", "Edit", "Delete"];
const zoneManager = [
  ...["CULTIVATION_CYCLES", "HARVESTS", "WATER_MEASUREMENTS", "WORK_ASSIGNMENTS", "ATTENDANCE", "LABOR_WORKERS"].flatMap((code) => grant(code, full)),
  ...grant("CULTIVATION_LOGS", full), ...grant("HARVEST_PLANS", ["View"]),
];
const success = <T,>(data: T) => ({ status: "success" as const, data });
const access = () => fieldAccess({ subjectType: "Staff" }, state.grants as FunctionPermission[])!;

const staffing = (present: number, required: number) => ({ required, confirmed: present, outsiders: 0, present, missing: Math.max(0, required - present), invited: 0, full: present >= required });
const allowed = (patch: object = {}) => ({ canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false, ...patch });
let serial = 0;
const plan = (code: string, patch: object = {}) => ({
  id: `plan-${code}`, code, kind: "Seeding", status: "Ready", workDate: "2026-12-01", startsAt: null, expectedEndAt: null, zone: { id: zone, code: "DEMO-01", name: "Vùng 1" },
  raft: { id: `raft-${++serial}`, code: "B1-01" }, nurseryBatch: null, requiredPeople: 1, staffing: staffing(1, 1), allowed: allowed(), rowVersion: `v-${code}`, ...patch,
});
const plans = [
  plan("KNL000101", { kind: "Harvest", status: "Ready" }),
  plan("KNL000102", { status: "InProgress" }),
  plan("KNL000103", { kind: "Nursery", raft: null, nurseryAction: "Start", status: "Staffing", requiredPeople: 3, staffing: staffing(1, 3) }),
  plan("KNL000104", { status: "Cancelled" }),
  plan("KNL000105", { status: "Completed", workDate: "2026-12-01" }),
  plan("KNL000008", { status: "InProgress", workDate: "2026-11-28" }),
  plan("KNL000032", { kind: "Nursery", raft: null, nurseryAction: "Care", nurseryBatch: { id: "nb", code: "NU000009" }, allowManualComplete: true, status: "Ready", workDate: "2026-11-30", allowed: allowed({ canComplete: true }) }),
  plan("KNL000019", { status: "Staffing", workDate: "2026-11-30", requiredPeople: 5, staffing: staffing(0, 5) }),
  plan("KNL000020", { kind: "Harvest", status: "Ready", workDate: "2026-11-29", allowed: allowed({ canCancel: false }) }),
];
const sheetCard = (planId: string | null, patch: object = {}) => ({ key: "k", employeeId: "e", date: "2026-12-01", planId, job: "Thả giống", status: "NotChecked", cong: 0, minutes: 0, ...patch });
const sheet = {
  from: "2026-12-01", to: "2026-12-01", awaitingRequests: 2, employees: [
    { id: "e1", name: "An", type: "Staff", days: [{ date: "2026-12-01", cards: [sheetCard("p1", { checkInAt: "2026-12-01T07:00:00+07:00", status: "Missing" })], cong: 0, minutes: 0 }] },
    { id: "e2", name: "Bình", type: "Staff", days: [{ date: "2026-12-01", cards: [sheetCard("p1"), sheetCard("p2")], cong: 0, minutes: 0 }] },
    { id: "e3", name: "Cường", type: "Staff", days: [{ date: "2026-12-01", cards: [sheetCard("p1", { status: "ExcusedLeave" })], cong: 0, minutes: 0 }] },
    { id: "e4", name: "Dũng", type: "Staff", days: [] },
  ],
};
const lotRow = (code: string) => ({ id: `lot-${code}`, lotCode: code, zoneCode: "DEMO-01", raftCode: "B1-01", estimatedKg: 120.5 });
const waterRow = (measuredAt: string, outside: boolean) => ({ measuredAt, valuesOutside: outside ? ["ph"] : [], violatedValues: null });

const tileGroup = () => screen.getByRole("group", { name: "Số liệu chính" });
const flat = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");

beforeEach(() => {
  state.grants = zoneManager;
  state.selection = { status: "ready", zones: [{ id: zone, name: "Vùng 1", code: "DEMO-01" }], selectedIds: [zone], allSelected: true, label: "Tất cả vùng nuôi" };
  state.list.mockResolvedValue(success(plans));
  state.sheet.mockResolvedValue(success(sheet));
  state.lots.mockImplementation(async (query: { statusId: string }) => query.statusId === "2904"
    ? success({ items: [lotRow("LOT000001"), lotRow("LOT000002")], total: 2, page: 1, pageSize: 15, totals: {} })
    : success({ items: [], total: 5, page: 1, pageSize: 15, totals: {} }));
  state.water.mockResolvedValue(success({ items: [waterRow("2026-11-30T09:00:00+07:00", true)], total: 1, page: 1, pageSize: 100 }));
  state.complete.mockResolvedValue(success({}));
  state.cancel.mockResolvedValue(success({}));
  state.confirm.mockResolvedValue(true);
  state.prompt.mockResolvedValue("Mưa lớn");
  state.record.mockImplementation((p: { kind: string; code: string }) => ({
    action: p.kind === "Harvest" ? { label: "Ghi nhận thu hoạch", run: vi.fn() } : p.code === "KNL000102" ? { label: "Ghi nhận thả giống", run: vi.fn() } : undefined, popups: null,
  }));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("the Zone Manager's home", () => {
  it("opens with the title naming the zone, today's date and the quick buttons, only the first one primary", () => {
    render(<FieldHome access={access()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Việc trong vùng hôm nay · DEMO-01" })).toBeTruthy();
    expect(screen.getByText("01/12/2026")).toBeTruthy();
    const actions = within(screen.getByRole("navigation", { name: "Thao tác nhanh" }));
    const create = actions.getByRole("button", { name: "Tạo kế hoạch ngày làm" });
    expect(create.className).toContain("bg-primary");
    expect(actions.getByRole("link", { name: "Ghi số đo nước" }).getAttribute("href")).toBe("/operations/water");
    expect(actions.getByRole("link", { name: "Ghi nhật ký" }).getAttribute("href")).toBe("/farming/logs");
    expect(actions.getByRole("link", { name: "Ghi nhật ký" }).className).not.toContain("bg-primary");
  });

  it("opens the plan form for today from the primary button", async () => {
    render(<FieldHome access={access()} />);
    fireEvent.click(screen.getByRole("button", { name: "Tạo kế hoạch ngày làm" }));
    expect(screen.getByRole("dialog", { name: "Kế hoạch ngày làm" }).textContent).toContain("new 2026-12-01");
  });

  it("names the zones of the header chip and reads only them", async () => {
    const other = "22222222-2222-4222-8222-222222222222";
    state.selection = { status: "ready", zones: [{ id: zone, name: "Vùng 1", code: "DEMO-01" }, { id: other, name: "Vùng 2", code: "DEMO-02" }], selectedIds: [zone, other], allSelected: false, label: "2 vùng" };
    render(<FieldHome access={access()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Việc trong vùng hôm nay · DEMO-01, DEMO-02");
    await waitFor(() => expect(state.list).toHaveBeenCalled());
    expect(state.list.mock.calls[0][0]).toMatchObject({ zoneIds: [zone, other], to: "2026-12-01", from: "2026-11-01" });
    expect(state.lots.mock.calls[0][0]).toMatchObject({ zoneIds: `${zone},${other}` });
    expect(state.sheet.mock.calls[0][0]).toMatchObject({ zoneIds: [zone, other], from: "2026-12-01", to: "2026-12-01" });
  });

  it("shows four figures, each one link to its screen", async () => {
    render(<FieldHome access={access()} />);
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(4));
    const links = within(tileGroup()).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/work/schedule", "/work/attendance-sheet", "/farming/harvest-lots", "/operations/water"]);
    const text = links.map((link) => flat(link.textContent));
    expect(text[0]).toContain("Kế hoạch hôm nay"); expect(text[0]).toContain("Kế hoạch hôm nay41 đang làm"); expect(text[0]).toContain("1 đang làm · 1 chờ đủ người · 4 quá hạn");
    expect(text[1]).toContain("Người đã vào làm"); expect(text[1]).toContain("1/2");
    expect(text[2]).toContain("Lô thu hoạch"); expect(text[2]).toContain("2 chờ cân"); expect(text[2]).toContain("5 lô đang mở");
    expect(text[3]).toContain("Nước"); expect(text[3]).toContain("1"); expect(text[3]).toContain("DEMO-01 chưa đo hôm nay");
  });

  it("says Chưa đo when nothing was measured today and nothing is out of threshold", async () => {
    state.water.mockResolvedValue(success({ items: [waterRow("2026-11-30T09:00:00+07:00", false)], total: 1, page: 1, pageSize: 100 }));
    render(<FieldHome access={access()} />);
    const tile = await within(tileGroup()).findByRole("link", { name: /Nước/ });
    expect(flat(tile.textContent)).toContain("Chưa đo");
  });

  it("lists what needs doing, each row with its own buttons", async () => {
    render(<FieldHome access={access()} />);
    const todo = screen.getByRole("region", { name: "Cần xử lý" });
    const overdue = await within(todo).findByRole("region", { name: "Kế hoạch quá hạn" });
    expect(within(overdue).getAllByRole("listitem")).toHaveLength(4);
    expect(within(overdue).getByText(/KNL000008 · Thả giống · B1-01/)).toBeTruthy();
    // A seeding plan completes with its record: record or cancel, no Hoàn tất. A care day completes by hand.
    expect(within(overdue).queryByRole("button", { name: "Hoàn tất KNL000008" })).toBeNull();
    expect(within(overdue).getByRole("button", { name: "Ghi nhận KNL000008" })).toBeTruthy();
    expect(within(overdue).getByRole("button", { name: "Hủy KNL000008" })).toBeTruthy();
    expect(within(overdue).getByRole("button", { name: "Hoàn tất KNL000032" })).toBeTruthy();
    // A harvest plan is cancelled through its KHT and has no manual completion: only the record.
    expect(within(overdue).getByRole("button", { name: "Ghi nhận KNL000020" })).toBeTruthy();
    expect(within(overdue).queryByRole("button", { name: "Hủy KNL000020" })).toBeNull();
    // A plan short of people has Mời thêm in the first slot instead of nothing.
    expect(within(overdue).getByRole("button", { name: "Mời thêm vào KNL000019" })).toBeTruthy();
    expect(within(overdue).getByText("Chưa đủ người · 0/5 người", { exact: false })).toBeTruthy();
    const short = within(todo).getByRole("region", { name: "Kế hoạch hôm nay thiếu người" });
    expect(within(short).getByText("Thiếu 2 người (1/3)")).toBeTruthy();
    expect(within(short).getByRole("button", { name: "Mời thêm vào KNL000103" })).toBeTruthy();
    expect(within(short).getByRole("button", { name: "Thuê ngoài cho KNL000103" })).toBeTruthy();
    const lots = within(todo).getByRole("region", { name: "Lô thu hoạch chờ cân" });
    expect(within(lots).getByRole("link", { name: "Cân LOT000001" }).getAttribute("href")).toBe("/farming/harvest-lots?code=LOT000001&weigh=1");
    const requests = within(todo).getByRole("region", { name: "Yêu cầu của nhân viên" });
    expect(within(requests).getByText("2 yêu cầu chờ duyệt")).toBeTruthy();
    expect(within(todo).getByText("9 mục")).toBeTruthy();
  });

  it("gives every row of the panel two fixed slots, the empty ones kept, with Hủy in the second", async () => {
    render(<FieldHome access={access()} />);
    const todo = screen.getByRole("region", { name: "Cần xử lý" });
    await within(todo).findByRole("region", { name: "Kế hoạch quá hạn" });
    const rows = within(todo).getAllByRole("listitem");
    expect(rows.length).toBe(8);
    for (const row of rows) expect(row.querySelector("[data-slots]")!.children).toHaveLength(2);
    const slots = (code: string) => [...rows.find((row) => row.textContent?.includes(code))!.querySelector("[data-slots]")!.children].map((slot) => slot.textContent);
    expect(slots("KNL000008")).toEqual(["Ghi nhận", "Hủy"]);
    expect(slots("KNL000020")).toEqual(["Ghi nhận", ""]);
    expect(slots("KNL000019")).toEqual(["Mời thêm", "Hủy"]);
    expect(slots("LOT000001")).toEqual(["Cân", ""]);
    expect(slots("KNL000103")).toEqual(["Mời thêm", "Thuê ngoài"]);
  });

  it("completes an overdue care day in place: confirms, calls the plan, toasts and reads the home again", async () => {
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất KNL000032" }));
    await waitFor(() => expect(state.complete).toHaveBeenCalledWith("plan-KNL000032", "v-KNL000032"));
    expect(state.confirm).toHaveBeenCalledWith(expect.stringContaining("KNL000032"));
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã hoàn thành kế hoạch KNL000032." }));
    await waitFor(() => expect(state.list.mock.calls.length).toBeGreaterThan(1));
    expect(state.lots.mock.calls.length).toBeGreaterThan(2);
  });

  it("does not call the plan when the confirmation is declined", async () => {
    state.confirm.mockResolvedValue(false);
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất KNL000032" }));
    await waitFor(() => expect(state.confirm).toHaveBeenCalled());
    expect(state.complete).not.toHaveBeenCalled();
    expect(state.notify).not.toHaveBeenCalled();
  });

  it("shows the refusal of the API under the row and keeps the plan", async () => {
    state.complete.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_RECORD_REQUIRED" } });
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất KNL000032" }));
    expect((await screen.findByRole("alert")).textContent).toContain("hoàn thành khi ghi nhận xong việc");
    expect(state.notify).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Hoàn tất KNL000032" })).toBeTruthy();
  });

  it("cancels an overdue plan with the reason asked for", async () => {
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Hủy KNL000008" }));
    await waitFor(() => expect(state.cancel).toHaveBeenCalledWith("plan-KNL000008", "Mưa lớn", "v-KNL000008"));
    expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã hủy kế hoạch KNL000008." });
  });

  it("opens the plan on its record, the staffing dialogs and the requests from the rows", async () => {
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ghi nhận KNL000008" }));
    expect(screen.getByRole("dialog", { name: "Kế hoạch ngày làm" }).textContent).toBe("plan-KNL000008 record");
    cleanup();
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Mời thêm vào KNL000103" }));
    expect(screen.getByRole("dialog", { name: "Mời thêm" }).textContent).toBe("KNL-plan-KNL000103");
    cleanup();
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Thuê ngoài cho KNL000103" }));
    expect(screen.getByRole("dialog", { name: "Thuê ngoài" })).toBeTruthy();
    cleanup();
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Duyệt" }));
    expect(screen.getByRole("dialog", { name: "Duyệt yêu cầu" })).toBeTruthy();
  });

  it("shows a row per plan of today, not the cancelled one, each with its next step in the first slot and Mở in the second", async () => {
    render(<FieldHome access={access()} />);
    const list = await screen.findByRole("region", { name: "Kế hoạch hôm nay" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual(["KNL000101", "KNL000102", "KNL000103", "KNL000105"]);
    const [harvest, seeding, nursery, done] = cards.map((card) => within(card));
    expect(harvest.getByText("Thu hoạch · B1-01 · Cả ngày · Người 1/1")).toBeTruthy();
    expect(harvest.getByText("Đủ người")).toBeTruthy();
    expect(harvest.getByRole("button", { name: "Ghi nhận thu hoạch: KNL000101" })).toBeTruthy();
    expect(harvest.getByRole("button", { name: "Mở KNL000101" })).toBeTruthy();
    expect(seeding.getByText("Đang làm")).toBeTruthy();
    expect(seeding.getByRole("button", { name: "Ghi nhận thả giống: KNL000102" })).toBeTruthy();
    expect(nursery.getByText("Chưa đủ người")).toBeTruthy();
    expect(nursery.getByText("Người 1/3", { exact: false })).toBeTruthy();
    expect(nursery.getByRole("button", { name: "Mời thêm: KNL000103" })).toBeTruthy();
    expect(done.getByText("Hoàn thành")).toBeTruthy();
    expect(done.queryAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([null, "Mở KNL000105"]);
    for (const row of cards) expect(row.querySelector("[data-slots]")!.children).toHaveLength(2);
    fireEvent.click(harvest.getByRole("button", { name: "Mở KNL000101" }));
    expect(screen.getByRole("dialog", { name: "Kế hoạch ngày làm" }).textContent).toBe("plan-KNL000101 info");
  });

  it("runs the record of the plan screen from the card, and completes a care day in place", async () => {
    const run = vi.fn();
    state.record.mockImplementation((p: { code: string }) => ({ action: p.code === "KNL000101" ? { label: "Ghi nhận thu hoạch", run } : undefined, popups: null }));
    state.list.mockResolvedValue(success([plans[0], plan("KNL000106", { kind: "Nursery", raft: null, nurseryAction: "Care", nurseryBatch: { id: "nb", code: "NU000009" }, allowManualComplete: true, allowed: allowed({ canComplete: true }) })]));
    render(<FieldHome access={access()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ghi nhận thu hoạch: KNL000101" }));
    expect(run).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tất: KNL000106" }));
    await waitFor(() => expect(state.complete).toHaveBeenCalledWith("plan-KNL000106", "v-KNL000106"));
  });

  it("says plainly when nothing needs doing and there is no plan today", async () => {
    state.list.mockResolvedValue(success([]));
    state.sheet.mockResolvedValue(success({ ...sheet, awaitingRequests: 0, employees: [] }));
    state.lots.mockResolvedValue(success({ items: [], total: 0, page: 1, pageSize: 15, totals: {} }));
    render(<FieldHome access={access()} />);
    expect(await screen.findByText("Không có việc cần xử lý")).toBeTruthy();
    expect(screen.getByText(/Hôm nay chưa có kế hoạch ngày làm/)).toBeTruthy();
  });

  it("keeps the nursery batches and the confirmed harvest plans as a side column, and has no water card or lists of functions", async () => {
    render(<FieldHome access={access()} />);
    await screen.findByRole("region", { name: "Kế hoạch hôm nay" });
    expect(screen.getByRole("region", { name: "Đợt ươm đang chạy" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Kế hoạch thu hoạch đã chốt" })).toBeTruthy();
    expect(screen.queryByText(/Danh mục quản lý|Cảnh báo chất lượng nước|Tổng quan hoạt động/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Công việc" })).toBeNull();
  });

  it("shows and reads only what the account may open", async () => {
    state.grants = zoneManager.filter((item) => !["WORK_ASSIGNMENTS", "ATTENDANCE", "WATER_MEASUREMENTS", "CULTIVATION_LOGS", "HARVEST_PLANS"].includes(item.functionCode));
    render(<FieldHome access={access()} />);
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(1));
    expect(within(tileGroup()).getByRole("link").getAttribute("href")).toBe("/farming/harvest-lots");
    expect(screen.queryByRole("button", { name: "Tạo kế hoạch ngày làm" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Ghi số đo nước" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Ghi nhật ký" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Kế hoạch hôm nay" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Kế hoạch quá hạn" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Yêu cầu của nhân viên" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Kế hoạch thu hoạch đã chốt" })).toBeNull();
    expect(state.list).not.toHaveBeenCalled();
    expect(state.sheet).not.toHaveBeenCalled();
    expect(state.water).not.toHaveBeenCalled();
  });

  it("hides the Duyệt row when the account may view the attendance but not decide requests", async () => {
    state.grants = zoneManager.filter((item) => !(item.functionCode === "ATTENDANCE" && item.action !== "View"));
    render(<FieldHome access={access()} />);
    await screen.findByRole("region", { name: "Kế hoạch quá hạn" });
    expect(screen.queryByRole("region", { name: "Yêu cầu của nhân viên" })).toBeNull();
    expect(screen.getByText("1/2")).toBeTruthy();
  });

  it("offers a retry in the figure whose read failed and keeps the others", async () => {
    state.sheet.mockResolvedValue({ status: "error", httpStatus: 503, uncertain: false });
    render(<FieldHome access={access()} />);
    expect((await screen.findAllByText("Chưa tải được số liệu."))).toHaveLength(1);
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(3));
    state.sheet.mockResolvedValue(success(sheet));
    fireEvent.click(screen.getAllByRole("button", { name: "Thử lại" })[0]);
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(4));
  });

  it("waits for the zones of the header before reading anything", () => {
    state.selection = { status: "loading", zones: [], selectedIds: [], allSelected: true, label: "" };
    render(<FieldHome access={access()} />);
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    expect(state.list).not.toHaveBeenCalled();
    expect(state.lots).not.toHaveBeenCalled();
  });
});
