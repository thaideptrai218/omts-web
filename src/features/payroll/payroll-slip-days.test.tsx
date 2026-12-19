// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast-provider";
import type { SlipDay } from "./contracts";
import { ids, ok, polyfillDialog, slipDetail } from "./payroll-test-fixtures";

const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] as unknown[] } },
  repo: { slip: vi.fn(), saveAdjustments: vi.fn(), exportSlip: vi.fn() },
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("@/features/employee-api/employee-kind-badge-by-id", () => ({ EmployeeKindBadgeById: () => null }));
vi.mock("./repository", () => ({ payrollRepository: state.repo }));
vi.mock("@/features/operations/workforce-correction-dialog", () => ({
  AttendanceCorrectionDialog: ({ employeeId, day, onSaved }: { employeeId: string; day: string; onSaved(): void }) =>
    <div role="dialog" aria-label="Sửa chấm công"><span>{employeeId}/{day}</span><button type="button" onClick={onSaved}>Lưu chấm công</button></div>,
}));
import { PayrollSlipDetail } from "./payroll-slip-detail";

const job = (over = {}) => ({ jobName: "Thu hoạch", kind: "Shift" as const, minutes: 480, hours: 8, shifts: 4, rate: 300_000, amount: 1_200_000, unrated: false, raftCodes: "B01", ...over });
const day = (date: string, status: string, statusName: string, over: Partial<SlipDay> = {}): SlipDay => ({ date, status, statusName, minutes: 0, hours: 0, shifts: 0, amount: 0, jobs: [], ...over });
const days: SlipDay[] = [
  day("2026-09-01", "Paid", "Đủ vào-ra", { checkInAt: "2026-09-01T00:00:00Z", checkOutAt: "2026-09-01T09:00:00Z", amount: 1_200_000, hours: 8, shifts: 4, jobs: [job()] }),
  day("2026-09-02", "Paid", "Đủ vào-ra", { checkInAt: "2026-09-02T00:00:00Z", checkOutAt: "2026-09-02T09:00:00Z", amount: 1_200_000, hours: 8, shifts: 4, jobs: [job()] }),
  day("2026-09-03", "BelowThreshold", "Dưới mức tính công", { checkInAt: "2026-09-03T00:00:00Z", checkOutAt: "2026-09-03T01:00:00Z", hours: 1 }),
  day("2026-09-04", "Incomplete", "Chấm công thiếu", { checkInAt: "2026-09-04T00:00:00Z" }),
  day("2026-09-05", "NotCheckedIn", "Chưa chấm công"),
  day("2026-09-06", "Unrated", "Chưa có đơn giá", { jobs: [job({ unrated: true, rate: 0, amount: 0 })] }),
  day("2026-09-07", "LeaveExcused", "Nghỉ có phép"),
  day("2026-09-08", "NoSchedule", "Không có lịch"),
];
const mount = () => render(<ToastProvider><PayrollSlipDetail slipId={ids.slipA} initialTab="attendance" /></ToastProvider>);
const grid = () => screen.findByRole("table", { name: "Chấm công chi tiết" });
const tone = (name: string) => within(screen.getByRole("table", { name: "Chấm công chi tiết" })).getByText(name).closest("span")!;

beforeEach(() => { polyfillDialog(); state.repo.slip.mockResolvedValue(ok(slipDetail({ status: "Provisional", days }))); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

/** The list opens on "Có việc" (days without a schedule are hidden); these tests look at the whole period. */
const showAll = async () => { await userEvent.setup().click(screen.getByRole("button", { name: "Tất cả" })); };

it("opens on the days with work or leave and hides the days without a schedule until Tất cả is chosen", async () => {
  mount();
  await grid();
  expect(screen.getByRole("button", { name: "Có việc", pressed: true })).toBeTruthy();
  expect(within(screen.getByRole("table", { name: "Chấm công chi tiết" })).queryByText("Không có lịch")).toBeNull();
  expect(within(screen.getByRole("table", { name: "Chấm công chi tiết" })).getByText("Nghỉ có phép")).toBeTruthy();
});

it("lists every day of the period with the columns of the design and a status for each", async () => {
  mount();
  await grid();
  await showAll();
  const table = within(screen.getByRole("table", { name: "Chấm công chi tiết" }));
  expect(table.getAllByRole("columnheader").map((head) => head.textContent)).toEqual(["Ngày", "Bè", "Loại việc", "Vào - ra", "Giờ công", "Số công", "Đơn giá", "Thành tiền", "Trạng thái"]);
  expect(table.getAllByRole("row")).toHaveLength(1 + days.length);
  for (const label of ["Dưới mức tính công", "Chấm công thiếu", "Chưa chấm công", "Chưa có đơn giá", "Nghỉ có phép", "Không có lịch"]) expect(table.getAllByText(label)).toHaveLength(1);
  expect(table.getAllByText("Đủ vào-ra")).toHaveLength(2);
});

it("colours the status dot like the attendance sheet legend and explains the status in a tooltip", async () => {
  mount();
  await grid();
  await showAll();
  const dot = (name: string) => tone(name).querySelector("i")!.getAttribute("data-tone");
  expect([dot("Chấm công thiếu"), dot("Chưa chấm công"), dot("Dưới mức tính công"), dot("Chưa có đơn giá"), dot("Nghỉ có phép"), dot("Không có lịch")])
    .toEqual(["missing", "unchecked", "todo", "todo", "leave", "none"]);
  expect(tone("Chấm công thiếu").getAttribute("title")).toContain("Thiếu giờ vào hoặc giờ ra");
});

it("mutes the amount of a day that adds no pay", async () => {
  mount();
  await grid();
  await showAll();
  const table = within(screen.getByRole("table", { name: "Chấm công chi tiết" }));
  expect(table.getAllByTestId("unpaid-amount")).toHaveLength(6);
});

it("offers Sửa chấm công on a day short of a check-out or a check-in and opens that correction", async () => {
  const user = userEvent.setup();
  mount();
  const table = within(await grid());
  expect(table.getAllByRole("button", { name: /Sửa chấm công/ })).toHaveLength(2);
  await user.click(table.getByRole("button", { name: /Sửa chấm công.*04\/09\/2026/ }));
  const dialog = await screen.findByRole("dialog", { name: "Sửa chấm công" });
  expect(dialog.textContent).toContain(`${ids.empA}/2026-09-04`);
  await user.click(within(dialog).getByRole("button", { name: "Lưu chấm công" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sửa chấm công" })).toBeNull());
  expect(within(await grid()).getAllByRole("button", { name: /Đã sửa, sửa lại/ })).toHaveLength(1);
});

it("links a job without a rate to the job rates", async () => {
  mount();
  expect(within(await grid()).getByRole("link", { name: "Đặt đơn giá" }).getAttribute("href")).toBe("/operations/job-types?search=Thu%20ho%E1%BA%A1ch");
});

it("filters the days: all, with work, with pay", async () => {
  const user = userEvent.setup();
  mount();
  await grid();
  const rows = () => within(screen.getByRole("table", { name: "Chấm công chi tiết" })).getAllByRole("row").length - 1;
  expect(screen.getByRole("button", { name: "Có việc", pressed: true })).toBeTruthy();
  expect(rows()).toBe(7);
  await user.click(screen.getByRole("button", { name: "Có tính lương" }));
  expect(rows()).toBe(2);
  await user.click(screen.getByRole("button", { name: "Tất cả" }));
  expect(rows()).toBe(8);
});

it("ends with the total of the whole period whatever the filter shows", async () => {
  const user = userEvent.setup();
  mount();
  await grid();
  await user.click(screen.getByRole("button", { name: "Có tính lương" }));
  const total = screen.getByTestId("slip-days-total");
  expect(total.textContent).toContain("Tổng: 8 công tính lương · 1 ngày 0 công · 1 ngày nghỉ");
  expect(total.textContent).toContain("2.400.000");
});

it("keeps the table of paid rows when the API sends no days", async () => {
  state.repo.slip.mockResolvedValue(ok(slipDetail({ status: "Provisional" })));
  mount();
  expect(within(await grid()).getAllByRole("columnheader").map((head) => head.textContent)).toContain("Hình thức");
  expect(screen.queryByTestId("slip-days-total")).toBeNull();
});
