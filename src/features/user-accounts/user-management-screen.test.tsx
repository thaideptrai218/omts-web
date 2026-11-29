// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ToastProvider } from "@/components/ui/toast-provider";

const ids = { gone: "55555555-5555-4555-8555-555555555555", self: "99999999-9999-4999-8999-999999999999", ngoc: "11111111-1111-4111-8111-111111111111", minh: "22222222-2222-4222-8222-222222222222", emp: "33333333-3333-4333-8333-333333333333" };
const mocks = vi.hoisted(() => ({ query: "", subject: "CooperativeOwner", accountId: "", accounts: [] as Record<string, unknown>[], deleted: [] as Record<string, unknown>[], workZones: [] as string[],
  detail: vi.fn(), mutate: vi.fn(), create: vi.fn(), reset: vi.fn(), loadOptions: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(mocks.query) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/components/ui/screen-guide", () => ({ ScreenGuide: () => null }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subject, accountId: mocks.accountId, username: "chu.htx" } }) }));
vi.mock("@/features/operations/lookups", () => ({ loadOptions: mocks.loadOptions }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: async () => ({ status: "success", data: { items: [{ id: ids.emp, code: "NV1", fullName: "Nguyễn Văn An", phoneNumber: "0900000001", employeeType: "Staff", account: null, workingZones: mocks.workZones.map((id) => ({ id, code: id, name: id })) }], page: 1, pageSize: 100, total: 1 } }) }) }));
vi.mock("@/features/api-workspace/workspace-repository", async (original) => ({ ...(await original<object>()), createWorkspaceRepository: () => ({ detail: mocks.detail, mutate: mocks.mutate }) }));
vi.mock("@/features/account-access/user-management-repository", () => ({ createStaffAccount: mocks.create, resetAccountPassword: mocks.reset }));
vi.mock("@/features/account-access/user-grant-editor", () => ({ UserGrantEditor: () => <p>Bộ chọn vai trò và vùng</p> }));
vi.mock("@/features/device-sessions-api/devices-panel", () => ({ DevicesPanel: () => <p>Thiết bị của chính bạn</p> }));
vi.mock("@/features/personal-api/role-read-view", () => ({ RolePermissionReadView: ({ record }: { record: { code?: string } }) => <p>Ma trận quyền {record.code}</p> }));
import { UserManagementScreen } from "./user-management-screen";

const pair = (role: string, zoneId: string | null, zoneName: string | null) => ({ id: `${role}-${zoneId}`, zoneId, zoneName, allZones: !zoneId, role, roleName: role });
const account = (id: string, username: string, displayName: string, extra: Record<string, unknown> = {}) =>
  ({ id, username, displayName, phoneNumber: "0900000000", email: null, status: "Active", mustChangePassword: false, employeeId: null, pairs: [], rowVersion: `rv-${id}`, note: null, deleted: false, ...extra });
const quanLy = account("a1", "quanlyvung1", "Lê Minh Tuấn", { pairs: [pair("ZONE_MANAGER", ids.ngoc, "Ngọc Vừng"), pair("ZONE_MANAGER", ids.minh, "Minh Châu")], employeeId: ids.emp });
const keToan = account("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "ketoan1", "Phạm Kế Toán", { pairs: [pair("ACCOUNTANT", null, null)], email: "ketoan@example.com" });
const locked = account("a3", "bi.khoa", "Bị Khóa", { status: "Locked" });
const pending = account("a4", "moi.tao", "Mới Tạo", { mustChangePassword: true });
const gone = account("a5", "da.xoa", "Đã Xóa", { status: "Deleted", deleted: true });
const owner = account(ids.self, "owner", "Chủ HTX", { subjectType: "CooperativeOwner" });
const zones = [{ id: ids.ngoc, name: "Ngọc Vừng", statusId: 101 }, { id: ids.minh, name: "Minh Châu", statusId: 101 }];
const roles = [{ id: "role-zm", code: "ZONE_MANAGER" }, { id: "role-ac", code: "ACCOUNTANT" }];

const show = () => render(<ToastProvider><UserManagementScreen /></ToastProvider>);
const chevron = (name: string) => screen.getByRole("button", { name: new RegExp(`^(Mở|Thu gọn) tài khoản ${name}$`) });
const row = (name: string) => chevron(name).closest("tr")!;
/** The display names listed, in order (the detail row of an open account is not a listed account). */
const listed = () => screen.getAllByRole("row").slice(1).filter((tr) => tr.querySelectorAll("td").length > 1).map((tr) => tr.querySelectorAll("td")[1].textContent);
const openAccount = async (name: string) => { show(); fireEvent.click(await screen.findByRole("button", { name: `Mở tài khoản ${name}` })); return within(await screen.findByRole("region", { name: `Chi tiết tài khoản ${name}` })); };

beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear();
  Object.assign(mocks, { workZones: [ids.ngoc], query: "", subject: "CooperativeOwner", accountId: ids.self, accounts: [quanLy, keToan, locked, pending], deleted: [gone] });
  mocks.loadOptions.mockImplementation(async (resource: string) =>
    ({ status: "success", data: resource === "zones" ? zones : resource === "roles" ? roles : resource === "accounts" ? [...mocks.accounts] : [] }));
  mocks.detail.mockImplementation(async (id: string) => ({ status: "success", data: [...mocks.accounts, ...mocks.deleted, owner, ...roles].find((item) => item.id === id) }));
});
afterEach(cleanup);

describe("Quản lý người dùng", () => {
  it("is one screen with an Accounts tab and a Roles tab", async () => {
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    expect(screen.getByRole("heading", { name: "Quản lý người dùng" })).toBeTruthy();
    const tabs = within(screen.getByRole("group", { name: "Chọn tab" }));
    expect(tabs.getAllByRole("button").map((button) => [button.textContent, button.getAttribute("aria-pressed")])).toEqual([["Tài khoản người dùng", "true"], ["Quản lý vai trò", "false"]]);
    fireEvent.click(tabs.getByRole("button", { name: "Quản lý vai trò" }));
    expect(screen.getByRole("columnheader", { name: "Vai trò" })).toBeTruthy();
    expect(screen.queryByRole("searchbox", { name: "Tìm tài khoản" })).toBeNull();
  });
  it("opens the roles tab from ?tab=roles", async () => {
    mocks.query = "tab=roles";
    show();
    expect(await screen.findByRole("columnheader", { name: "Thao tác" })).toBeTruthy();
  });
  it("keeps everyone but the Owner out", () => {
    mocks.subject = "Staff";
    show();
    expect(screen.queryByRole("searchbox", { name: "Tìm tài khoản" })).toBeNull();
    expect(mocks.loadOptions).not.toHaveBeenCalled();
  });
});

describe("Tài khoản người dùng list", () => {
  it("shows name, login, phone, role summary and state of each account, and no action button on a closed row", async () => {
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Mở dòng", "Tên hiển thị", "Tên đăng nhập", "Điện thoại", "Vai trò", "Trạng thái"]);
    const first = within(row("Lê Minh Tuấn"));
    expect(first.getByText("quanlyvung1")).toBeTruthy();
    // One chip per role: the role, then its zones in a single line.
    expect(first.getByText("Quản lý vùng", { selector: "strong" }).parentElement?.textContent).toBe("Quản lý vùng: Ngọc Vừng, Minh Châu");
    expect(within(row("Phạm Kế Toán")).getByText("Kế toán", { selector: "strong" }).parentElement?.textContent).toBe("Kế toán: tất cả vùng");
    expect(within(row("Bị Khóa")).getByText("Ngừng hoạt động")).toBeTruthy();
    expect(within(row("Mới Tạo")).getByText("Chờ đổi mật khẩu")).toBeTruthy();
    expect(within(row("Lê Minh Tuấn")).getByText("Đang hoạt động")).toBeTruthy();
    expect(within(row("Mới Tạo")).getByText("Chưa có vai trò")).toBeTruthy();
    expect(screen.queryByText("Đã Xóa")).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Chỉnh sửa|Xóa|Đổi mật khẩu)$/ })).toBeNull();
  });
  it("tags your own account with Tôi, and names the Owner and a linked employee as roles", async () => {
    mocks.accounts = [owner, account("w1", "nv.an", "Nhân Viên An", { employeeId: ids.emp }), quanLy];
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Chủ HTX" });
    expect(within(row("Chủ HTX")).getByText("Tôi")).toBeTruthy();
    expect(within(row("Lê Minh Tuấn")).queryByText("Tôi")).toBeNull();
    expect(within(row("Chủ HTX")).getByText("Chủ hợp tác xã", { selector: "strong" }).parentElement?.textContent).toBe("Chủ hợp tác xã: tất cả vùng");
    expect(within(row("Nhân Viên An")).getByText("Nhân viên", { selector: "strong" }).parentElement?.textContent).toBe("Nhân viên: Zalo Mini App");
  });
  it("shows 10 rows a page with the 10/30/50 choice, and the other page on request", async () => {
    mocks.accounts = Array.from({ length: 12 }, (_, index) => account(`b${index}`, `user${index}`, `Người ${String(index).padStart(2, "0")}`));
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Người 00" });
    expect(listed()).toHaveLength(10);
    expect(screen.getByText("1–10 trong 12 tài khoản")).toBeTruthy();
    expect(within(screen.getByRole("navigation", { name: "Phân trang" })).getAllByRole("option").map((option) => option.textContent)).toEqual(["10 dòng", "30 dòng", "50 dòng"]);
    fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
    expect(listed()).toHaveLength(2);
  });
  it("filters by role, zone, state and linked employee, and clears them", async () => {
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    fireEvent.click(screen.getByLabelText("Kế toán"));
    expect(listed()).toEqual(["Phạm Kế Toán"]);
    fireEvent.click(screen.getByLabelText("Chưa có vai trò"));
    expect(listed()).toEqual(["Bị Khóa", "Mới Tạo"]);
    fireEvent.click(screen.getByLabelText("Nhân viên", { selector: "input[name=account-role]" }));
    expect(listed()).toEqual(["Lê Minh Tuấn"]);
    fireEvent.click(screen.getByLabelText("Tất cả", { selector: "input[name=account-role]" }));
    fireEvent.change(screen.getByLabelText("Vùng"), { target: { value: ids.minh } });
    expect(listed()).toEqual(["Lê Minh Tuấn", "Phạm Kế Toán"]);
    fireEvent.click(screen.getByLabelText("Có", { selector: "input[name=account-employee]" }));
    expect(listed()).toEqual(["Lê Minh Tuấn"]);
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại" }));
    fireEvent.click(screen.getByLabelText("Ngừng hoạt động", { selector: "input[name=account-state]" }));
    expect(listed()).toEqual(["Bị Khóa"]);
    fireEvent.click(screen.getByLabelText("Chờ đổi mật khẩu", { selector: "input[name=account-state]" }));
    expect(listed()).toEqual(["Mới Tạo"]);
  });
  it("searches login name, name, phone and email", async () => {
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    const search = screen.getByRole("searchbox", { name: "Tìm tài khoản" });
    fireEvent.change(search, { target: { value: "ketoan@example" } });
    expect(listed()).toEqual(["Phạm Kế Toán"]);
    fireEvent.change(search, { target: { value: "quanlyvung1" } });
    expect(listed()).toEqual(["Lê Minh Tuấn"]);
    fireEvent.change(search, { target: { value: "khong co ai" } });
    expect(screen.getByText("Không có tài khoản phù hợp bộ lọc.")).toBeTruthy();
  });
  it("never lists deleted accounts: no switch, no Đã xóa filter, includeDeleted never sent", async () => {
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("radio", { name: "Đã xóa" })).toBeNull();
    expect(screen.queryByText("Đã Xóa")).toBeNull();
    for (const call of mocks.loadOptions.mock.calls) expect(call[2]?.includeDeleted).toBeUndefined();
  });
  it("drops a deleted account even if the server sends one", async () => {
    mocks.accounts = [quanLy, gone];
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    expect(screen.queryByRole("button", { name: "Mở tài khoản Đã Xóa" })).toBeNull();
  });
  it("adds the optional email, employee and note columns from the column picker, and sorts by a header", async () => {
    mocks.accounts = [account("n1", "z.user", "Zeta", { note: "Giữ máy chung" }), account("n2", "a.user", "Alpha")];
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Zeta" });
    expect(screen.queryByRole("columnheader", { name: "Ghi chú" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Chọn trường hiển thị" }));
    fireEvent.click(screen.getByLabelText("Ghi chú"));
    expect(screen.getByText("Giữ máy chung")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tên hiển thị" }));
    expect(listed()).toEqual(["Alpha", "Zeta"]);
  });
});

describe("create account", () => {
  const open = async () => { show(); await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" }); fireEvent.click(screen.getByRole("button", { name: "Tạo tài khoản" })); return within(screen.getByRole("dialog", { name: "Tạo tài khoản người dùng" })); };
  const credential = { account: { id: "new-id", username: "tran.binh", displayName: "Trần Bình" }, temporaryPassword: "Tmp-Secret-1!", temporaryPasswordExpiresAt: "2026-11-27T12:00:00+07:00" };
  const fill = (dialog: ReturnType<typeof within>) => {
    fireEvent.change(dialog.getByLabelText("Tên hiển thị *"), { target: { value: "Trần Bình" } });
    fireEvent.change(dialog.getByLabelText("Điện thoại *"), { target: { value: "0912345678" } });
  };
  it("creates without an employee and without a role, shows the password once, then a toast", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: credential });
    const dialog = await open();
    expect(dialog.getByText("Hệ thống tạo mật khẩu tạm, hiện một lần sau khi lưu.")).toBeTruthy();
    fill(dialog);
    expect((dialog.getByLabelText("Tên đăng nhập *") as HTMLInputElement).value).toBe("tran.binh");
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    expect(await screen.findByText("Tmp-Secret-1!")).toBeTruthy();
    expect(mocks.create).toHaveBeenCalledWith({ displayName: "Trần Bình", username: "tran.binh", phoneNumber: "0912345678", email: null, employeeId: null, grants: [], note: null });
    fireEvent.click(screen.getByRole("button", { name: "Đã bàn giao, đóng" }));
    expect(screen.queryByText("Tmp-Secret-1!")).toBeNull();
    expect(await screen.findByText("Đã tạo tài khoản tran.binh.")).toBeTruthy();
    expect(mocks.loadOptions.mock.calls.filter(([resource]) => resource === "accounts").length).toBeGreaterThan(1);
  });
  it("offers only Staff without an account, links the chosen one and sends several role rows", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: credential });
    const dialog = await open();
    await waitFor(() => expect(dialog.getByRole("option", { name: /Nguyễn Văn An/ })).toBeTruthy());
    fireEvent.change(dialog.getByLabelText("Gắn với nhân viên"), { target: { value: ids.emp } });
    expect((dialog.getByLabelText("Tên hiển thị *") as HTMLInputElement).value).toBe("Nguyễn Văn An");
    expect((dialog.getByLabelText("Điện thoại *") as HTMLInputElement).value).toBe("0900000001");
    fireEvent.change(dialog.getByLabelText("Vai trò của dòng 1"), { target: { value: "ZONE_MANAGER" } });
    await waitFor(() => expect(dialog.getByRole("button", { name: "Ngọc Vừng" })).toBeTruthy());
    fireEvent.click(dialog.getByRole("button", { name: "Ngọc Vừng" }));
    fireEvent.click(dialog.getByRole("button", { name: "+ Thêm phân quyền" }));
    // A zone appears once: Ngọc Vừng is no longer offered in the second row.
    fireEvent.change(dialog.getByLabelText("Vai trò của dòng 2"), { target: { value: "ZONE_MANAGER" } });
    expect(dialog.getAllByRole("button", { name: "Ngọc Vừng" })).toHaveLength(1);
    fireEvent.click(dialog.getAllByRole("button", { name: "Minh Châu" })[1]);
    fireEvent.click(dialog.getByRole("button", { name: "+ Thêm phân quyền" }));
    fireEvent.change(dialog.getByLabelText("Vai trò của dòng 3"), { target: { value: "ACCOUNTANT" } });
    expect(dialog.getByText("Kế toán làm việc ở tất cả vùng.")).toBeTruthy();
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    // A second Kế toán only warns; OK goes on.
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await screen.findByText("Tmp-Secret-1!");
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ employeeId: ids.emp, grants: [{ zoneId: ids.ngoc, role: "ZONE_MANAGER" }, { zoneId: ids.minh, role: "ZONE_MANAGER" }, { zoneId: null, role: "ACCOUNTANT" }] });
  });
  it("never offers the reserved Employee role", async () => {
    const dialog = await open();
    expect(dialog.getAllByRole("option").map((option) => option.textContent)).not.toContain("Employee");
    expect(within(dialog.getByLabelText("Vai trò của dòng 1")).getAllByRole("option").map((option) => option.textContent)).toEqual(["Chọn vai trò", "Quản lý vùng", "Kế toán"]);
  });
  it("warns before a second Kế toán and continues only on OK", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: credential });
    const dialog = await open(); fill(dialog);
    fireEvent.change(dialog.getByLabelText("Vai trò của dòng 1"), { target: { value: "ACCOUNTANT" } });
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    expect(await screen.findByText(/Hợp tác xã đã có Kế toán là Phạm Kế Toán/)).toBeTruthy();
    expect(mocks.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
    await screen.findByText("Tmp-Secret-1!");
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
  it("warns in the create form when a chosen zone is not among the picked employee's work zones, and still lets you save", async () => {
    const dialog = await open();
    expect(dialog.queryByRole("note")).toBeNull();
    await waitFor(() => expect(dialog.getByRole("option", { name: /Nguyễn Văn An/ })).toBeTruthy());
    fireEvent.change(dialog.getByLabelText("Gắn với nhân viên"), { target: { value: ids.emp } });
    fireEvent.change(dialog.getByLabelText("Vai trò của dòng 1"), { target: { value: "ZONE_MANAGER" } });
    await waitFor(() => expect(dialog.getByRole("button", { name: "Minh Châu" })).toBeTruthy());
    fireEvent.click(dialog.getByRole("button", { name: "Ngọc Vừng" }));
    expect(dialog.queryByRole("note")).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Minh Châu" }));
    expect(dialog.getByRole("note").textContent).toContain("Người này chưa được ghi làm việc ở vùng Minh Châu.");
    expect(dialog.getByRole("link", { name: "Mở hồ sơ nhân viên" })).toBeTruthy();
    expect(dialog.getByRole("button", { name: "Lưu" }).hasAttribute("disabled")).toBe(false);
  });
  it("asks for a zone when Quản lý vùng has none, without sending", async () => {
    const dialog = await open(); fill(dialog);
    fireEvent.change(dialog.getByLabelText("Vai trò của dòng 1"), { target: { value: "ZONE_MANAGER" } });
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    expect(dialog.getByRole("alert").textContent).toMatch(/ít nhất một vùng/);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("keeps the form after a refusal and does not replay an uncertain write", async () => {
    mocks.create.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-ACCOUNT-09", uncertain: false });
    const dialog = await open(); fill(dialog);
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    expect(await dialog.findByText(/đã có người dùng/)).toBeTruthy();
    expect((dialog.getByLabelText("Tên hiển thị *") as HTMLInputElement).value).toBe("Trần Bình");
    mocks.create.mockResolvedValue({ status: "error", httpStatus: 503, uncertain: true });
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    await dialog.findByText(/Chưa biết tài khoản đã được tạo chưa/);
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    expect(mocks.create).toHaveBeenCalledTimes(2);
  });
});

describe("account opened under its row", () => {
  it("opens right below the clicked row on Thông tin, one account at a time, and closes on a second click", async () => {
    const detail = await openAccount("Lê Minh Tuấn");
    expect(row("Lê Minh Tuấn").nextElementSibling?.contains(detail.getByRole("tab", { name: "Thông tin" }))).toBe(true);
    expect(detail.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Thông tin", "Phân quyền", "Thiết bị đăng nhập"]);
    expect(screen.queryByRole("dialog", { name: "Tài khoản Lê Minh Tuấn" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mở tài khoản Phạm Kế Toán" }));
    await screen.findByRole("region", { name: "Chi tiết tài khoản Phạm Kế Toán" });
    expect(screen.queryByRole("region", { name: "Chi tiết tài khoản Lê Minh Tuấn" })).toBeNull();
    fireEvent.click(chevron("Phạm Kế Toán"));
    expect(screen.queryByRole("region", { name: /^Chi tiết tài khoản/ })).toBeNull();
  });
  it("shows the facts read only, with the linked employee as a link to the Nhân viên screen", async () => {
    const detail = await openAccount("Lê Minh Tuấn");
    const facts = within(detail.getByLabelText("Thông tin tài khoản"));
    expect(facts.getByText("quanlyvung1")).toBeTruthy();
    expect(facts.getByText("Đang hoạt động")).toBeTruthy();
    expect(facts.getByText("Chưa có ghi chú")).toBeTruthy();
    expect(facts.getByRole("link", { name: "Nguyễn Văn An" }).getAttribute("href")).toContain(`/workspace/employees?recordId=${ids.emp}`);
    expect(detail.queryByRole("textbox")).toBeNull();
  });
  it("puts Xóa and Sao chép quyền on the left of the footer and Chỉnh sửa, Đổi mật khẩu and Ngừng hoạt động on the right", async () => {
    const detail = await openAccount("Lê Minh Tuấn");
    const footer = detail.getByRole("contentinfo");
    const [left, right] = Array.from(footer.children).map((side) => Array.from(side.querySelectorAll("button")).map((button) => button.textContent));
    expect([left, right]).toEqual([["Xóa", "Sao chép quyền"], ["Chỉnh sửa", "Đổi mật khẩu", "Ngừng hoạt động"]]);
  });
  it("edits in place with the row version, then confirms with a toast", async () => {
    mocks.mutate.mockResolvedValue({ status: "success", data: { ...quanLy, note: "Trực ca đêm", rowVersion: "rv-new" } });
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.change(detail.getByLabelText("Ghi chú"), { target: { value: "Trực ca đêm" } });
    fireEvent.click(detail.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith("update", { displayName: "Lê Minh Tuấn", username: "quanlyvung1", phoneNumber: "0900000000", email: null, note: "Trực ca đêm", rowVersion: "rv-a1" }, "a1"));
    expect(await screen.findByText("Đã lưu tài khoản quanlyvung1.")).toBeTruthy();
    await waitFor(() => expect(detail.queryByRole("form", { name: "Sửa thông tin tài khoản" })).toBeNull());
  });
  it("drops an edit with Bỏ qua without writing", async () => {
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.click(detail.getByRole("button", { name: "Bỏ qua" }));
    expect(detail.getByLabelText("Thông tin tài khoản")).toBeTruthy();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it("warns, with a link to the employee, when a granted zone is not among the employee's work zones", async () => {
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("tab", { name: "Phân quyền" }));
    const note = await detail.findByRole("note");
    expect(note.textContent).toContain("Người này chưa được ghi làm việc ở vùng Minh Châu. Nên thêm vùng đó vào hồ sơ nhân viên.");
    expect(within(note).getByRole("link", { name: "Mở hồ sơ nhân viên" }).getAttribute("href")).toBe(`/workspace/employees?recordId=${ids.emp}&search=${encodeURIComponent("Nguyễn Văn An")}`);
    expect(detail.getByText("Bộ chọn vai trò và vùng")).toBeTruthy();
  });
  it("shows no zone note when the employee works in every granted zone, or the account has no employee", async () => {
    mocks.workZones = [ids.ngoc, ids.minh];
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("tab", { name: "Phân quyền" }));
    await detail.findByText("Bộ chọn vai trò và vùng");
    await waitFor(() => expect(detail.queryByRole("note")).toBeNull());
    cleanup();
    const other = await openAccount("Phạm Kế Toán");
    fireEvent.click(other.getByRole("tab", { name: "Phân quyền" }));
    expect(other.queryByRole("note")).toBeNull();
  });
  it("tells you, on Thiết bị đăng nhập, that another person's devices are listed only on their own login", async () => {
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("tab", { name: "Thiết bị đăng nhập" }));
    expect(detail.getByText(/chỉ xem được khi chính Lê Minh Tuấn đăng nhập/)).toBeTruthy();
    expect(detail.queryByText("Thiết bị của chính bạn")).toBeNull();
  });
  it("lists the devices of your own account on Thiết bị đăng nhập", async () => {
    mocks.accounts = [{ ...quanLy, id: ids.self }];
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("tab", { name: "Thiết bị đăng nhập" }));
    expect(detail.getByText("Thiết bị của chính bạn")).toBeTruthy();
  });
  it("stops activity with a required reason and a toast, then unlocks", async () => {
    mocks.mutate.mockResolvedValueOnce({ status: "success", data: { ...quanLy, status: "Locked" } });
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("button", { name: "Ngừng hoạt động" }));
    const confirm = within(screen.getByRole("dialog", { name: "Ngừng hoạt động tài khoản?" }));
    expect((confirm.getByRole("button", { name: "Ngừng hoạt động" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(confirm.getByLabelText("Lý do ngừng hoạt động *"), { target: { value: "Nghỉ phép dài" } });
    fireEvent.click(confirm.getByRole("button", { name: "Ngừng hoạt động" }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith("lock", { reason: "Nghỉ phép dài" }, "a1"));
    expect(await screen.findByText("Đã ngừng hoạt động quanlyvung1.")).toBeTruthy();
  });
  it("unlocks a stopped account with a reason and disallows a password change while it is stopped", async () => {
    mocks.mutate.mockResolvedValue({ status: "success", data: { ...locked, status: "Active" } });
    const detail = await openAccount("Bị Khóa");
    expect((detail.getByRole("button", { name: "Đổi mật khẩu" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(detail.getByRole("button", { name: "Mở khóa" }));
    const confirm = within(screen.getByRole("dialog", { name: "Mở khóa tài khoản?" }));
    fireEvent.change(confirm.getByLabelText("Lý do mở khóa *"), { target: { value: "Đã quay lại" } });
    fireEvent.click(confirm.getByRole("button", { name: "Mở khóa" }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith("unlock", { reason: "Đã quay lại" }, "a3"));
    expect(await screen.findByText("Đã mở khóa bi.khoa.")).toBeTruthy();
  });
  it("changes the password and shows the new one once", async () => {
    mocks.reset.mockResolvedValue({ status: "success", data: { account: { id: "a1", username: "quanlyvung1", displayName: "Lê Minh Tuấn" }, temporaryPassword: "Reset-Secret-2!", temporaryPasswordExpiresAt: "2026-11-27T12:00:00+07:00" } });
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("button", { name: "Đổi mật khẩu" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Đổi mật khẩu?" })).getByRole("button", { name: "Đặt lại mật khẩu" }));
    expect(await screen.findByText("Reset-Secret-2!")).toBeTruthy();
    expect(mocks.reset).toHaveBeenCalledWith("a1");
  });
  it("deletes with a required reason and the row version, then closes the row", async () => {
    mocks.mutate.mockResolvedValue({ status: "success", data: { ...quanLy, status: "Deleted", deleted: true, employeeId: null } });
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("button", { name: "Xóa" }));
    const confirm = within(screen.getByRole("dialog", { name: "Xóa người dùng?" }));
    expect((confirm.getByRole("button", { name: "Xóa người dùng" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(confirm.getByLabelText("Lý do xóa *"), { target: { value: "Nghỉ việc" } });
    fireEvent.click(confirm.getByRole("button", { name: "Xóa người dùng" }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith("delete", { reason: "Nghỉ việc", rowVersion: "rv-a1" }, "a1"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Chi tiết tài khoản Lê Minh Tuấn" })).toBeNull());
    expect(await screen.findByText("Đã xóa tài khoản quanlyvung1.")).toBeTruthy();
  });
  it("offers no stop or delete for the Owner account or for yourself", async () => {
    mocks.accounts = [owner, quanLy];
    const mine = await openAccount("Chủ HTX");
    expect(mine.queryByRole("button", { name: "Ngừng hoạt động" })).toBeNull();
    expect(mine.queryByRole("button", { name: "Xóa" })).toBeNull();
    expect(mine.getByText(/đang đăng nhập nên không ngừng hoạt động hay xóa được/)).toBeTruthy();
  });
  it("copies the roles and zones of the account into a new account form", async () => {
    mocks.create.mockResolvedValue({ status: "success", data: { account: { id: "n", username: "tran.binh", displayName: "Trần Bình" }, temporaryPassword: "Tmp-Secret-1!", temporaryPasswordExpiresAt: "2026-11-27T12:00:00+07:00" } });
    const detail = await openAccount("Lê Minh Tuấn");
    fireEvent.click(detail.getByRole("button", { name: "Sao chép quyền" }));
    const dialog = within(screen.getByRole("dialog", { name: "Tạo tài khoản người dùng" }));
    expect((dialog.getByLabelText("Vai trò của dòng 1") as HTMLSelectElement).value).toBe("ZONE_MANAGER");
    await waitFor(() => expect(dialog.getByRole("button", { name: "Ngọc Vừng" }).getAttribute("aria-pressed")).toBe("true"));
    expect(dialog.getByRole("button", { name: "Minh Châu" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(dialog.getByLabelText("Tên hiển thị *"), { target: { value: "Trần Bình" } });
    fireEvent.change(dialog.getByLabelText("Điện thoại *"), { target: { value: "0912345678" } });
    fireEvent.submit(dialog.getByRole("button", { name: "Lưu" }).closest("form")!);
    await screen.findByText("Tmp-Secret-1!");
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ employeeId: null, grants: [{ zoneId: ids.ngoc, role: "ZONE_MANAGER" }, { zoneId: ids.minh, role: "ZONE_MANAGER" }] });
  });
  it("has nothing to copy for an account without a role", async () => {
    const detail = await openAccount("Mới Tạo");
    expect((detail.getByRole("button", { name: "Sao chép quyền" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("shows Không tìm thấy tài khoản for a deleted account opened by ?accountId=", async () => {
    mocks.query = `accountId=${ids.gone}`; mocks.deleted = [{ ...gone, id: ids.gone }];
    show();
    expect(await screen.findByText("Không tìm thấy tài khoản.")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Thông tin" })).toBeNull();
  });
  it("opens the account named by a single valid ?accountId= right under its row", async () => {
    mocks.query = "accountId=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    show();
    expect(await screen.findByRole("region", { name: "Chi tiết tài khoản Phạm Kế Toán" })).toBeTruthy();
    expect(row("Phạm Kế Toán").nextElementSibling?.querySelector("[role=tab]")).toBeTruthy();
  });
  it("jumps to the page of the account named by ?accountId=", async () => {
    mocks.accounts = [...Array.from({ length: 10 }, (_, index) => account(`c${index}`, `user${index}`, `Người ${index}`)), keToan];
    mocks.query = "accountId=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    show();
    expect(await screen.findByRole("region", { name: "Chi tiết tài khoản Phạm Kế Toán" })).toBeTruthy();
    expect(screen.getByText("11–11 trong 11 tài khoản")).toBeTruthy();
  });
  it("ignores an invalid or repeated ?accountId=", async () => {
    mocks.query = "accountId=khong-hop-le";
    show();
    await screen.findByRole("button", { name: "Mở tài khoản Lê Minh Tuấn" });
    expect(screen.queryByRole("region", { name: /^Chi tiết tài khoản/ })).toBeNull();
  });
});

describe("Quản lý vai trò", () => {
  const openRoles = async () => { show(); fireEvent.click(await screen.findByRole("button", { name: "Quản lý vai trò" })); await screen.findByRole("button", { name: "Xem quyền của Nhân viên" }); };
  const roleRow = (name: string) => screen.getByRole("button", { name: `Xem quyền của ${name}` }).closest("tr")!;
  it("lists every fixed role with its description, holders and one action: Xem quyền", async () => {
    await openRoles();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Mở dòng", "Vai trò", "Mô tả", "Tài khoản", "Thao tác"]);
    const rows = screen.getAllByRole("row").slice(1).map((tr) => Array.from(tr.querySelectorAll("td")).slice(1).map((cell) => cell.textContent));
    expect(rows.map(([name]) => name)).toEqual(["Chủ hợp tác xã", "Quản lý vùng", "Kế toán", "Nhân viên"]);
    expect(rows[1][2]).toBe("Lê Minh Tuấn");
    expect(rows[2][2]).toBe("Phạm Kế Toán");
    expect(rows[3][2]).toBe("Lê Minh Tuấn");
    expect(rows.every(([, description]) => description.length > 20)).toBe(true);
    expect(screen.getAllByRole("button", { name: /^Xem quyền của / })).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /Tạo vai trò|Sửa vai trò|Xóa vai trò/ })).toBeNull();
  });
  it("names the signed-in Owner as the holder of the Owner role, and Chưa có where nobody holds a role", async () => {
    mocks.accounts = [keToan];
    await openRoles();
    expect(within(roleRow("Chủ hợp tác xã")).getByText("Bạn (@chu.htx)")).toBeTruthy();
    expect(within(roleRow("Quản lý vùng")).getByText("Chưa có")).toBeTruthy();
    expect(within(roleRow("Nhân viên")).getByText("Chưa có")).toBeTruthy();
  });
  it("opens the read-only permission matrix of a staff role under its row", async () => {
    await openRoles();
    fireEvent.click(within(roleRow("Quản lý vùng")).getByRole("button", { name: "Xem quyền của Quản lý vùng" }));
    expect(await screen.findByText("Ma trận quyền ZONE_MANAGER")).toBeTruthy();
    expect(roleRow("Quản lý vùng").nextElementSibling?.textContent).toContain("Quyền của Quản lý vùng");
    fireEvent.click(within(roleRow("Kế toán")).getByRole("button", { name: "Xem quyền của Kế toán" }));
    expect(await screen.findByText("Ma trận quyền ACCOUNTANT")).toBeTruthy();
    expect(screen.queryByText("Ma trận quyền ZONE_MANAGER")).toBeNull();
    fireEvent.click(roleRow("Kế toán"));
    expect(screen.queryByText("Ma trận quyền ACCOUNTANT")).toBeNull();
  });
  it("says the Owner has every permission and the employee has none on the web", async () => {
    await openRoles();
    fireEvent.click(screen.getByRole("button", { name: "Xem quyền của Chủ hợp tác xã" }));
    expect(within(screen.getByRole("region", { name: "Quyền của Chủ hợp tác xã" })).getByText(/mọi quyền/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem quyền của Nhân viên" }));
    expect(within(screen.getByRole("region", { name: "Quyền của Nhân viên" })).getByText(/Zalo Mini App/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Quyền của Chủ hợp tác xã" })).toBeNull();
  });
});
