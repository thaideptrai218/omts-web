// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: state.read, write: state.write }) }));
import { JobTypesScreen } from "./job-types-screen";

const job = (n: number, extra: object = {}) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, name: `Công việc ${n}`, statusId: 101, status: "InUse", rowVersion: `v${n}`,
  currentRate: { hourlyRate: 25000, effectiveFrom: "2026-01-01" }, otherRates: [], ...extra });
const page = (items = [job(1)]) => ({ status: "success", data: { items, total: items.length, page: 1, pageSize: 20 } });
const failure = (code: string, httpStatus = 409) => ({ status: "error", httpStatus, code, uncertain: false });

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  try { window.localStorage.clear(); } catch { /* storage may be unavailable */ }
  state.read.mockImplementation(async (action: string) => action === "list" ? page() : failure("x"));
  state.write.mockResolvedValue({ status: "success", data: job(1, { name: "Đã lưu", rowVersion: "v2" }) });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function open(user: ReturnType<typeof userEvent.setup>, name = "Công việc 1") {
  render(<JobTypesScreen />);
  await screen.findByText(name);
  await user.click(screen.getByRole("button", { name: `Mở ${name}` }));
}

it("names the rate columns and says who is paid by which rate", async () => {
  render(<JobTypesScreen />);
  await screen.findByText("Công việc 1");
  for (const name of ["Tên", "Đơn giá / giờ (trường hợp đặc biệt)", "Áp dụng từ"]) expect(screen.getByRole("button", { name })).toBeTruthy();
  expect(screen.getByText("Đơn giá / công")).toBeTruthy();
  expect(screen.getByTestId("rate-note").textContent).toMatch(/Đơn giá \/ công dùng cho .*Đơn giá \/ giờ chỉ dùng cho nhân viên tính lương theo giờ/);
});

it("shows what a job type is for and saves a new plan kind against the version a rename answered with", async () => {
  const user = userEvent.setup();
  state.write.mockImplementation(async (action: string) => ({ status: "success", data: job(1, action === "rename" ? { name: "Gặt hàu", rowVersion: "v2" } : { name: "Gặt hàu", rowVersion: "v3", planKind: "Harvest" }) }));
  await open(user);
  expect(screen.getByText("Dùng cho kế hoạch")).toBeTruthy();
  expect(screen.getByText("Việc khác")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
  const name = screen.getByLabelText("Tên loại công việc");
  await user.clear(name);
  await user.type(name, "Gặt hàu");
  await user.selectOptions(screen.getByLabelText("Dùng cho kế hoạch"), "Harvest");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(state.write).toHaveBeenCalledTimes(2));
  expect(state.write.mock.calls[0].slice(0, 2)).toEqual(["rename", { name: "Gặt hàu", rowVersion: "v1" }]);
  expect(state.write.mock.calls[1].slice(0, 2)).toEqual(["plan-kind", { planKind: "Harvest", rowVersion: "v2" }]);
});

it("explains that another job type already holds the plan kind", async () => {
  const user = userEvent.setup();
  state.write.mockResolvedValue(failure("MSG-GEN-02"));
  await open(user);
  await user.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
  await user.selectOptions(screen.getByLabelText("Dùng cho kế hoạch"), "Seeding");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Đã có loại công việc khác đang dùng cho kế hoạch này");
});

it("warns before a job type that holds a plan kind is discontinued", async () => {
  const user = userEvent.setup();
  state.read.mockImplementation(async (action: string) => action === "list" ? page([job(1, { planKind: "Seeding" })]) : failure("x"));
  await open(user);
  expect(screen.getByText("Kế hoạch thả giống")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Ngừng dùng" }));
  expect(await screen.findByText(/không tạo được kế hoạch ngày làm thả giống/)).toBeTruthy();
  expect(state.write).not.toHaveBeenCalled();
});

it("creates a job type for a kind of plan", async () => {
  const user = userEvent.setup();
  render(<JobTypesScreen />);
  await screen.findByText("Công việc 1");
  await user.click(screen.getByRole("button", { name: "Thêm loại công việc" }));
  await user.type(screen.getByLabelText("Tên loại công việc *"), "Gặt hàu");
  await user.selectOptions(screen.getByLabelText("Dùng cho kế hoạch"), "Harvest");
  await user.type(screen.getByLabelText("Đơn giá mỗi giờ (trường hợp đặc biệt) *"), "27000");
  await user.type(screen.getByLabelText("Đơn giá mỗi công (không bắt buộc)"), "300000");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.write).toHaveBeenCalledWith("create", expect.objectContaining({ name: "Gặt hàu", planKind: "Harvest", hourlyRate: 27000, shiftRate: 300000 }), expect.anything()));
});
