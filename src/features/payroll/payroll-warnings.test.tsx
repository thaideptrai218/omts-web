// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast-provider";
import type { PayrollWarning } from "./contracts";
import { detail, ids, ok, polyfillDialog, slip } from "./payroll-test-fixtures";

const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] as unknown[] } },
  repo: { detail: vi.fn(), create: vi.fn(), reload: vi.fn(), finalize: vi.fn(), cancel: vi.fn(), exportSheet: vi.fn(), slip: vi.fn(), pay: vi.fn() },
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("@/features/employee-api/employee-kind-badge-by-id", () => ({ EmployeeKindBadgeById: () => null }));
vi.mock("@/features/api-workspace/workspace-repository", () => ({ createWorkspaceRepository: () => ({ list: vi.fn() }) }));
vi.mock("./repository", () => ({ payrollRepository: state.repo }));
vi.mock("@/features/operations/workforce-correction-dialog", () => ({
  AttendanceCorrectionDialog: ({ employeeId, day }: { employeeId: string; day: string }) => <div role="dialog" aria-label="Sửa chấm công">{employeeId}/{day}</div>,
}));
import { PayrollCreateDialog } from "./payroll-create-dialog";
import { PayrollDetailPanel } from "./payroll-detail-panel";

const warnings: PayrollWarning[] = [
  { kind: "NoSalarySetup", employeeId: ids.empB, employeeName: "Trần Thị B", message: "Trần Thị B chưa thiết lập lương." },
  { kind: "NoShiftRate", employeeId: ids.empA, employeeName: "Nguyễn Văn A", jobName: "Treo giống", message: "Treo giống chưa có đơn giá công (Nguyễn Văn A)." },
  { kind: "IncompleteAttendance", employeeId: ids.empA, employeeName: "Nguyễn Văn A", dates: ["2026-09-02", "2026-09-09"], message: "Nguyễn Văn A: 2 ngày chấm công thiếu giờ vào hoặc ra." },
];
const sheet = (over = {}) => detail({ status: "Provisional", ...over });
const mountPanel = () => render(<ToastProvider><PayrollDetailPanel id={ids.a} onChanged={vi.fn()} /></ToastProvider>);

beforeEach(() => { polyfillDialog(); state.repo.detail.mockResolvedValue(ok(sheet({ warnings }))); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows an orange strip with the count and one line per warning above the tabs", async () => {
  mountPanel();
  const strip = await screen.findByTestId("payroll-warning-strip");
  expect(strip.textContent).toContain("⚠ 3 vấn đề làm thiếu tiền lương — sửa trước khi chốt");
  const lines = within(within(strip).getByRole("list", { name: "Vấn đề làm thiếu tiền lương" })).getAllByRole("listitem");
  expect(lines).toHaveLength(3);
  expect(lines[0].textContent).toContain("Trần Thị B chưa thiết lập lương.");
  expect(strip.compareDocumentPosition(screen.getByRole("tablist", { name: "Nội dung bảng lương" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("links each warning to where it is fixed", async () => {
  const user = userEvent.setup();
  mountPanel();
  const strip = within(await screen.findByTestId("payroll-warning-strip"));
  expect(strip.getByRole("link", { name: "Thiết lập lương" }).getAttribute("href")).toBe(`/workspace/employees?recordId=${ids.empB}&search=Tr%E1%BA%A7n%20Th%E1%BB%8B%20B`);
  expect(strip.getByRole("link", { name: "Đặt đơn giá" }).getAttribute("href")).toBe("/operations/job-types?search=Treo%20gi%E1%BB%91ng");
  await user.click(strip.getByRole("button", { name: "Sửa chấm công 09/09/2026" }));
  expect((await screen.findByRole("dialog", { name: "Sửa chấm công" })).textContent).toBe(`${ids.empA}/2026-09-09`);
});

it("hides the strip when nothing is short of pay, and when the API sends no warnings", async () => {
  state.repo.detail.mockResolvedValue(ok(sheet({ warnings: [] })));
  const { unmount } = mountPanel();
  await screen.findByRole("tablist", { name: "Nội dung bảng lương" });
  expect(screen.queryByTestId("payroll-warning-strip")).toBeNull();
  unmount();
  state.repo.detail.mockResolvedValue(ok(sheet()));
  mountPanel();
  await screen.findByRole("tablist", { name: "Nội dung bảng lương" });
  expect(screen.queryByTestId("payroll-warning-strip")).toBeNull();
});

it("adds a Cảnh báo column to the payslips with the short name of each warning", async () => {
  const user = userEvent.setup();
  state.repo.detail.mockResolvedValue(ok(sheet({ warnings, slips: [
    slip({ warnings: [warnings[1], warnings[2]] }), slip({ id: ids.slipB, code: "PL000002", employeeId: ids.empB, employeeName: "Trần Thị B", warnings: [warnings[0]] }),
    slip({ id: "4b0a1c6e-5a1e-4f4b-9c5e-0a7f6a1c9d13", code: "PL000003", employeeId: "4b0a1c6e-5a1e-4f4b-9c5e-0a7f6a1c9d23", employeeName: "Lê Văn C" }),
  ] })));
  mountPanel();
  await user.click(await screen.findByRole("tab", { name: "Phiếu lương" }));
  const table = within(await screen.findByRole("table", { name: "Phiếu lương" }));
  expect(table.getByRole("columnheader", { name: "Cảnh báo" })).toBeTruthy();
  const rows = table.getAllByRole("row");
  const of = (code: string) => rows.find((row) => row.textContent?.includes(code))!;
  expect(of("PL000001").textContent).toContain("Chưa có đơn giá");
  expect(of("PL000001").textContent).toContain("Chấm công thiếu (2 ngày)");
  expect(within(of("PL000001")).getByText("Chưa có đơn giá").getAttribute("title")).toContain("Treo giống chưa có đơn giá công");
  expect(of("PL000002").textContent).toContain("Chưa thiết lập lương");
  expect(of("PL000003").textContent).not.toContain("Chưa có đơn giá");
});

it("a refused new sheet lists the reason of each employee with the way to fix it", async () => {
  const user = userEvent.setup();
  state.repo.create.mockResolvedValue({ status: "error", httpStatus: 400, code: "MSG-GEN-01", uncertain: false, hrProblem: { field: "Period", hint: "Kỳ này chưa có nhân viên nào có lương: Dinh Cong Thai: ...", items: [
    { kind: "NoShiftRate", employeeId: ids.empA, employeeName: "Dinh Cong Thai", jobName: "Thu hoạch", message: "Dinh Cong Thai: 4 ngày công nhưng Thu hoạch chưa có đơn giá công." },
    { kind: "IncompleteAttendance", employeeId: ids.empB, employeeName: "Hà", dates: ["2026-09-02"], message: "Hà: 1 ngày chấm công thiếu giờ vào hoặc ra (02/09)." },
  ] } });
  render(<ToastProvider><PayrollCreateDialog onClose={vi.fn()} onCreated={vi.fn()} /></ToastProvider>);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  const box = within(await screen.findByTestId("create-refusal"));
  const lines = box.getAllByRole("listitem");
  expect(lines).toHaveLength(2);
  expect(lines[0].textContent).toContain("Dinh Cong Thai: 4 ngày công nhưng Thu hoạch chưa có đơn giá công.");
  expect(box.getByRole("link", { name: "Đặt đơn giá" })).toBeTruthy();
  expect(box.getByRole("button", { name: "Sửa chấm công 02/09/2026" })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText(/Kỳ làm việc chưa hợp lệ/)).toBeNull());
});

it("a refused new sheet without items keeps the one-line hint", async () => {
  const user = userEvent.setup();
  state.repo.create.mockResolvedValue({ status: "error", httpStatus: 400, code: "MSG-GEN-01", uncertain: false, hrProblem: { field: "Period", hint: "Kỳ này chưa có nhân viên nào có lương hoặc giờ công." } });
  render(<ToastProvider><PayrollCreateDialog onClose={vi.fn()} onCreated={vi.fn()} /></ToastProvider>);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Kỳ làm việc chưa hợp lệ: Kỳ này chưa có nhân viên nào có lương hoặc giờ công.")).toBeTruthy();
  expect(screen.queryByTestId("create-refusal")).toBeNull();
});
