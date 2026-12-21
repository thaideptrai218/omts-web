// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), orderDetail: vi.fn(), planDetail: vi.fn(), push: vi.fn(), subjectType: "CooperativeOwner" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType, accountId: "529ec3ce-af8f-42f7-a08f-4bab36ba7e99", username: "owner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: mocks.read, write: mocks.write }) }));
vi.mock("@/features/sales-orders/repository", () => ({ orderRepository: { detail: mocks.orderDetail } }));
vi.mock("@/features/harvest-plans/repository", () => ({ planRepository: { detail: mocks.planDetail } }));
vi.mock("@/features/sales-orders/order-customer-picker", () => ({
  OrderCustomerPicker: ({ customer, onPick }: { customer: { name: string } | null; onPick(value: { id: string; code: string; name: string; phone: string }): void }) =>
    customer ? <span>{customer.name}</span> : <button type="button" onClick={() => onPick({ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e80", code: "KH000009", name: "Khách Bình", phone: "" })}>Chọn khách Bình</button>,
}));
import { ToastProvider } from "@/components/ui/toast-provider";
import { PurchaseRequestsDialog } from "./requests-dialog";
import { harvestPlan, orderId, planId, request } from "./__tests__/request-fixture";

const page = (items: ReturnType<typeof request>[]) => ({ status: "success", data: { items, page: 1, pageSize: 50, total: items.length } });
const orderWithPlan = { status: "success", data: { id: orderId, harvestPlans: [{ id: planId, code: "KHT000005", statusId: 4201, status: "Draft", plannedAt: null }] } };
let lists: Record<string, ReturnType<typeof request>[]>;

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => {
  vi.resetAllMocks(); mocks.subjectType = "CooperativeOwner";
  lists = { "3201": [request()], "3205": [], "3207": [], "3202": [], "3203": [], "3204": [], "3206": [] };
  mocks.read.mockImplementation(async (action: string, query: Record<string, string>) => action === "list" && query.status ? page(lists[query.status] ?? []) : action === "list" ? { status: "success", data: [] } : action === "detail" ? { status: "success", data: request() } : { status: "error", httpStatus: 403, uncertain: false });
  mocks.orderDetail.mockResolvedValue(orderWithPlan);
  mocks.planDetail.mockResolvedValue({ status: "success", data: harvestPlan("Staffing") });
});
afterEach(cleanup);

const mount = (props: Partial<Parameters<typeof PurchaseRequestsDialog>[0]> = {}) => {
  const onClose = vi.fn(), onChanged = vi.fn();
  render(<ToastProvider><PurchaseRequestsDialog onClose={onClose} onChanged={onChanged} {...props} /></ToastProvider>);
  return { onClose, onChanged };
};
const cardOf = async (name = "Thương lái An") => (await screen.findByText(name)).closest("button") as HTMLElement;
const answer = (name: string) => screen.findByRole("button", { name });
const tab = (name: string) => screen.getByRole("tab", { name });

describe("the list", () => {
  it("lists what waits for the cooperative as cards with the code and time, the customer, the content, the plan and the status", async () => {
    mount();
    const card = await cardOf();
    expect(within(card).getByText("YC000012")).toBeTruthy(); expect(within(card).getByText("29/11/2026 08:15")).toBeTruthy();
    expect(within(card).getByText("KH000007 · 0900000001")).toBeTruthy();
    expect(card.textContent).toContain("Hàu sữa · 12 lồng (~300 kg) · 50.000 ₫/kg · nhận 12/12");
    expect(within(card).getByText("Giao sáng")).toBeTruthy(); expect(within(card).getByText("Chờ HTX phản hồi")).toBeTruthy();
    expect(await within(card).findByText("KHT000005")).toBeTruthy();
    expect(within(card).getByText(/Chưa đủ người 2\/5/)).toBeTruthy();
    expect(within(card).queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByRole("table")).toBeNull(); expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual(["Chờ HTX phản hồi", "Chờ thương lái đồng ý", "Đã xử lý"]);
    // Both waiting statuses are read: 3201 and the older 3205.
    expect(mocks.read.mock.calls.filter((call) => call[0] === "list").map((call) => call[1].status).sort()).toEqual(["3201", "3205"]);
  });
  it("disables Nhận đơn with the reason until the harvest plan has enough people, and enables it once staffed", async () => {
    mount();
    const accept = await answer("Nhận đơn");
    await waitFor(() => expect(accept.closest("span")?.getAttribute("title")).toContain("chưa đủ người (2/5)"));
    expect((accept as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Từ chối" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Gửi điều chỉnh" }) as HTMLButtonElement).disabled).toBe(false);
    cleanup();
    mocks.planDetail.mockResolvedValue({ status: "success", data: harvestPlan("Ready") });
    mount();
    await waitFor(() => expect((screen.getByRole("button", { name: "Nhận đơn" }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getAllByText("Đủ người 5/5").length).toBeGreaterThan(0);
  });
  it("filters the customer by name, code or phone and by the day sent", async () => {
    lists["3201"] = [request(), request({ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e90", code: "YC000013", customer: { id: "x", name: "Bình Nguyên", phoneNumber: null, currentDebt: 0, code: "KH000008" }, sentAt: "2026-10-01T10:00:00+07:00" })];
    const user = userEvent.setup(); mount();
    await screen.findByText("Bình Nguyên");
    await user.type(screen.getByRole("searchbox", { name: "Tìm khách hàng" }), "binh");
    expect(screen.queryByText("Thương lái An")).toBeNull(); expect(screen.getByText("Bình Nguyên")).toBeTruthy();
    await user.clear(screen.getByRole("searchbox", { name: "Tìm khách hàng" })); await user.type(screen.getByRole("searchbox", { name: "Tìm khách hàng" }), "KH000007");
    expect(screen.getByText("Thương lái An")).toBeTruthy(); expect(screen.queryByText("Bình Nguyên")).toBeNull();
  });
  it("reads the other groups of the toolbar by their statuses", async () => {
    lists["3207"] = [request({ statusId: 3207, proposal: { cages: 8, pricePerKg: 48000, pickupDate: "2999-12-13", note: null, proposedAt: "2026-11-29T09:00:00+07:00", agreedAt: null } })];
    const user = userEvent.setup(); mount();
    await screen.findByText("Thương lái An");
    await user.click(tab("Chờ thương lái đồng ý"));
    const card = await cardOf();
    expect(card.textContent).toContain("Đã đề xuất 8 lồng · 48.000 ₫/kg · nhận 13/12");
    expect(((await answer("Từ chối")) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("Đang chờ thương lái trả lời")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nhận đơn" })).toBeNull(); expect(screen.queryByRole("button", { name: "Gửi điều chỉnh" })).toBeNull();
    await user.click(tab("Đã xử lý"));
    await waitFor(() => expect(mocks.read.mock.calls.filter((call) => call[0] === "list").map((call) => call[1].status)).toEqual(expect.arrayContaining(["3202", "3203", "3204", "3206"])));
  });
  it("opens the first card beside the list and the detail of another card when it is chosen or reached with the arrow keys", async () => {
    lists["3201"] = [request(), request({ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e90", code: "YC000013", customer: { id: "x", name: "Bình Nguyên", phoneNumber: null, currentDebt: 0, code: "KH000008" }, sentAt: "2026-10-01T10:00:00+07:00" })];
    const user = userEvent.setup(); mount();
    expect(await screen.findByRole("region", { name: "Chi tiết yêu cầu YC000012" })).toBeTruthy();
    const second = await cardOf("Bình Nguyên");
    await user.click(second);
    expect(await screen.findByRole("region", { name: "Chi tiết yêu cầu YC000013" })).toBeTruthy(); expect(screen.queryByRole("region", { name: "Chi tiết yêu cầu YC000012" })).toBeNull();
    expect(second.getAttribute("aria-current")).toBe("true");
    await user.keyboard("{ArrowUp}");
    expect(await screen.findByRole("region", { name: "Chi tiết yêu cầu YC000012" })).toBeTruthy();
  });
  it("says so when nothing waits", async () => {
    lists["3201"] = [];
    mount();
    expect(await screen.findByText("Không có yêu cầu nào đang chờ HTX phản hồi.")).toBeTruthy();
  });
  it("shows the staff only what they may see: no buttons to answer", async () => {
    mocks.subjectType = "Staff"; mount();
    await cardOf();
    await screen.findByRole("list", { name: "Các bước của yêu cầu mua" });
    expect(screen.queryByRole("button", { name: /Nhận đơn/ })).toBeNull(); expect(screen.queryByRole("button", { name: /Từ chối/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Lập yêu cầu thay khách/ })).toBeNull();
  });
});

describe("the detail", () => {
  it("shows the five steps with the blocked one and its reason, the terms, the plan and the history", async () => {
    mount();
    const steps = await screen.findByRole("list", { name: "Các bước của yêu cầu mua" });
    await waitFor(() => expect(within(steps).getByText(/Kế hoạch & người/).closest("li")?.getAttribute("aria-current")).toBe("step"));
    expect(await within(steps).findByText(/Bị chặn: Kế hoạch KHT000005 chưa đủ người/)).toBeTruthy();
    const terms = screen.getByRole("region", { name: "Thông tin yêu cầu mua" });
    expect(terms.textContent).toContain("12 lồng (~300 kg)"); expect(terms.textContent).toContain("50.000 ₫/kg"); expect(terms.textContent).toContain("15.000.000 ₫"); expect(terms.textContent).toContain("12/12/2999");
    const plan = screen.getByRole("region", { name: "Kế hoạch thu hoạch" });
    expect(plan.textContent).toContain("KHT000005"); expect(plan.textContent).toContain("B01"); expect(plan.textContent).toContain("Chủ HTX");
    expect(within(plan).getByRole("link", { name: "Mở KHT" }).getAttribute("href")).toBe("/farming/harvest-plans?code=KHT000005");
    expect(within(screen.getByRole("region", { name: "Lịch sử thoả thuận" })).getByText("Thương lái gửi yêu cầu")).toBeTruthy();
    // No plan yet: the way to make one is the KHT stepper started for the order of the request.
  });
  it("offers to plan the harvest through the KHT stepper of the order when there is no plan yet", async () => {
    mocks.orderDetail.mockResolvedValue({ status: "success", data: { id: orderId, harvestPlans: [] } });
    const user = userEvent.setup(); mount();
    await user.click(await screen.findByRole("button", { name: "Lập kế hoạch thu hoạch" }));
    expect(mocks.push).toHaveBeenCalledWith(`/farming/harvest-plans/new?order=${orderId}`);
  });
  it("shows the plan made in the mobile app and links it, without offering to make one", async () => {
    lists["3201"] = [request({ workPlan: { id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e95", code: "KN000020", status: "Staffing", workDate: "2999-12-12", requiredPeople: 3, staffed: false } })];
    mount();
    const plan = await screen.findByRole("region", { name: "Kế hoạch thu hoạch" });
    expect(within(plan).getByRole("link", { name: "Mở kế hoạch ngày làm KN000020" }).getAttribute("href")).toBe("/work/schedule?code=KN000020");
    expect(within(plan).queryByRole("button", { name: "Lập kế hoạch thu hoạch" })).toBeNull();
    expect(mocks.orderDetail).not.toHaveBeenCalled();
  });
  it("shows Hủy only when the API says the request can be cancelled", async () => {
    lists["3201"] = [request({ canCancel: true, placedByCooperative: true })];
    mount();
    const detail = await screen.findByRole("region", { name: "Chi tiết yêu cầu YC000012" });
    expect(within(detail).getByRole("button", { name: /Hủy yêu cầu/ })).toBeTruthy();
    expect(within(detail).getByRole("button", { name: /Từ chối/ })).toBeTruthy();
    expect(within(detail).getByText("HTX lập yêu cầu thay khách")).toBeTruthy();
  });
  it("tells that the trader has to answer, and links the order of an accepted request", async () => {
    lists["3207"] = [request({ statusId: 3207 })]; lists["3202"] = [request({ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e91", code: "YC000014", statusId: 3202, response: { acceptedCages: 10, pickupDate: "2999-12-13", payLaterAgreed: false, note: null, respondedAt: "2026-11-29T11:00:00+07:00" } })];
    const user = userEvent.setup(); mount();
    await screen.findByText("Thương lái An");
    await user.click(tab("Chờ thương lái đồng ý"));
    expect(await screen.findByText("Đang chờ thương lái trả lời")).toBeTruthy();
    await user.click(tab("Đã xử lý"));
    expect((await screen.findByRole("link", { name: "Xem đơn đặt hàng DH000031" })).getAttribute("href")).toBe("/sales/orders?code=DH000031");
  });
  it("opens on the request a link names by its code", async () => {
    lists["3201"] = [request(), request({ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e92", code: "YC000015", customer: { id: "y", name: "Thương lái Cúc", phoneNumber: null, currentDebt: 0, code: "KH000010" } })];
    mount({ reference: "YC000015" });
    expect(await screen.findByRole("region", { name: "Chi tiết yêu cầu YC000015" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Chi tiết yêu cầu YC000012" })).toBeNull();
  });
  it("says so when the request of a link does not exist", async () => {
    mount({ reference: "YC999999" });
    expect(await screen.findByText("Không tìm thấy yêu cầu mua YC999999.")).toBeTruthy();
  });
});

describe("answering", () => {
  beforeEach(() => { mocks.planDetail.mockResolvedValue({ status: "success", data: harvestPlan("Ready") }); });
  it("accepts with the cages, the delivery day and pay later, then links the order", async () => {
    mocks.write.mockResolvedValue({ status: "success", data: request({ statusId: 3202, response: { acceptedCages: 10, pickupDate: "2999-12-12", payLaterAgreed: true, note: null, respondedAt: "2026-11-29T11:00:00+07:00" } }) });
    const user = userEvent.setup(), { onChanged } = mount();
    await waitFor(() => expect((screen.getByRole("button", { name: "Nhận đơn" }) as HTMLButtonElement).disabled).toBe(false));
    await user.click(screen.getByRole("button", { name: "Nhận đơn" }));
    const dialog = await screen.findByRole("dialog", { name: "Nhận đơn YC000012" });
    const cages = within(dialog).getByLabelText(/Số lồng nhận/);
    await user.clear(cages); await user.type(cages, "10");
    await user.click(within(dialog).getByRole("switch", { name: "Cho trả sau" }));
    await user.click(within(dialog).getByRole("button", { name: "Nhận đơn" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalledWith("accept", { acceptedCages: 10, pickupDate: "2999-12-12", payLaterAgreed: true, note: null, rowVersion: "AAAA" }, expect.anything(), request().id));
    const done = await screen.findByRole("dialog", { name: "Đã nhận đơn" });
    expect(within(done).getByRole("link", { name: "Xem đơn đặt hàng DH000031" }).getAttribute("href")).toBe("/sales/orders?code=DH000031");
    // The next step is offered at once: the harvest plan the request already has.
    expect(within(done).getByRole("link", { name: "Mở kế hoạch thu hoạch KHT000005" }).getAttribute("href")).toBe("/farming/harvest-plans?code=KHT000005");
    expect(onChanged).toHaveBeenCalled();
  });
  it("does not accept more cages than the trader asked for", async () => {
    const user = userEvent.setup(); mount();
    await waitFor(() => expect((screen.getByRole("button", { name: "Nhận đơn" }) as HTMLButtonElement).disabled).toBe(false));
    await user.click(screen.getByRole("button", { name: "Nhận đơn" }));
    const dialog = await screen.findByRole("dialog", { name: "Nhận đơn YC000012" });
    const cages = within(dialog).getByLabelText(/Số lồng nhận/);
    await user.clear(cages); await user.type(cages, "13");
    await user.click(within(dialog).getByRole("button", { name: "Nhận đơn" }));
    expect(await within(dialog).findByText("Số lồng nhận phải từ 1 đến 12 lồng.")).toBeTruthy();
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it("asks for a reason before declining and sends it", async () => {
    mocks.write.mockResolvedValue({ status: "success", data: request({ statusId: 3203 }) });
    const user = userEvent.setup(), { onChanged } = mount();
    await user.click(await screen.findByRole("button", { name: "Từ chối" }));
    const dialog = await screen.findByRole("dialog", { name: /Từ chối yêu cầu YC000012\?/ });
    const agree = within(dialog).getByRole("button", { name: "Đồng ý" });
    expect((agree as HTMLButtonElement).disabled).toBe(true);
    await user.type(within(dialog).getByLabelText("Lý do"), "Hết hàng");
    await user.click(agree);
    await waitFor(() => expect(mocks.write).toHaveBeenCalledWith("decline", { note: "Hết hàng", rowVersion: "AAAA" }, expect.anything(), request().id));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
  it("sends other terms and shows the kg and amount they come to as they are typed", async () => {
    mocks.write.mockResolvedValue({ status: "success", data: request({ statusId: 3207 }) });
    const user = userEvent.setup(), { onChanged } = mount();
    await user.click(await screen.findByRole("button", { name: "Gửi điều chỉnh" }));
    const dialog = await screen.findByRole("dialog", { name: "Gửi điều chỉnh YC000012" });
    const cages = within(dialog).getByLabelText(/Số lồng \*/);
    await user.clear(cages); await user.type(cages, "8");
    const price = within(dialog).getByLabelText(/Giá mỗi kg/);
    await user.clear(price); await user.type(price, "48000");
    expect(within(dialog).getByText(/Khoảng 200 kg · thành tiền khoảng 9.600.000 ₫/)).toBeTruthy();
    await user.type(within(dialog).getByLabelText("Lời nhắn cho thương lái"), "Chỉ đủ người thu 8 lồng");
    await user.click(within(dialog).getByRole("button", { name: "Gửi điều chỉnh" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalledWith("propose", { cages: 8, pricePerKg: 48000, pickupDate: "2999-12-12", note: "Chỉ đủ người thu 8 lồng", rowVersion: "AAAA" }, expect.anything(), request().id));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
  it("refuses an adjustment that changes nothing", async () => {
    const user = userEvent.setup(); mount();
    await user.click(await screen.findByRole("button", { name: "Gửi điều chỉnh" }));
    const dialog = await screen.findByRole("dialog", { name: "Gửi điều chỉnh YC000012" });
    await user.click(within(dialog).getByRole("button", { name: "Gửi điều chỉnh" }));
    expect(await within(dialog).findByText("Điều chỉnh phải khác điều kiện hiện tại ở số lồng, giá hoặc ngày nhận.")).toBeTruthy();
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it("shows what the API refuses inside the dialog and keeps it open", async () => {
    mocks.write.mockResolvedValue({ status: "error", httpStatus: 400, code: "MSG-GEN-01", uncertain: false });
    const user = userEvent.setup(); mount();
    await user.click(await screen.findByRole("button", { name: "Nhận đơn" }));
    const dialog = await screen.findByRole("dialog", { name: "Nhận đơn YC000012" });
    await user.click(within(dialog).getByRole("button", { name: "Nhận đơn" }));
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Đã nhận đơn" })).toBeNull();
  });
});

describe("placing a request for a customer", () => {
  it("places it with the customer, product, cages and price, and refreshes", async () => {
    mocks.read.mockImplementation(async (action: string, query: Record<string, string>) => action === "list" && query.status ? page(lists[query.status] ?? [])
      : action === "list" ? { status: "success", data: [{ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e81", name: "Hàu sữa", unitPrice: 50000, statusId: 101, status: "InUse", rowVersion: "v1" }] } : { status: "error", httpStatus: 403, uncertain: false });
    mocks.write.mockResolvedValue({ status: "success", data: { request: request({ id: "529ec3ce-af8f-42f7-a08f-4bab36ba7e93", code: "YC000016", placedByCooperative: true, canCancel: true }), message: "ok", messageCode: "MSG-GEN-05", replayed: false } });
    const user = userEvent.setup(), { onChanged } = mount();
    await screen.findByText("Thương lái An");
    await user.click(screen.getByRole("button", { name: /Lập yêu cầu thay khách/ }));
    const dialog = await screen.findByRole("dialog", { name: "Lập yêu cầu mua thay khách" });
    await user.click(within(dialog).getByRole("button", { name: "Chọn khách Bình" }));
    await waitFor(() => expect(within(dialog).getByRole("option", { name: "Hàu sữa" })).toBeTruthy());
    await user.selectOptions(within(dialog).getByRole("combobox", { name: /Sản phẩm/ }), "529ec3ce-af8f-42f7-a08f-4bab36ba7e81");
    await user.type(within(dialog).getByLabelText(/Số lồng \*/), "10");
    await user.type(within(dialog).getByLabelText(/Giá mỗi kg/), "50000");
    await user.click(within(dialog).getByRole("button", { name: "Lập yêu cầu" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalledWith("place", expect.objectContaining({ customerId: "529ec3ce-af8f-42f7-a08f-4bab36ba7e80", productId: "529ec3ce-af8f-42f7-a08f-4bab36ba7e81", requestedCages: 10, pricePerKg: 50000, note: null, clientOperationId: expect.any(String) }), expect.anything()));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
  it("needs a customer before it sends anything", async () => {
    const user = userEvent.setup(); mount();
    await screen.findByText("Thương lái An");
    await user.click(screen.getByRole("button", { name: /Lập yêu cầu thay khách/ }));
    const dialog = await screen.findByRole("dialog", { name: "Lập yêu cầu mua thay khách" });
    fireEvent.submit(dialog.querySelector("form")!);
    expect(await within(dialog).findByText("Chọn khách hàng.")).toBeTruthy();
    expect(mocks.write).not.toHaveBeenCalled();
  });
});

describe("closing", () => {
  it("closes with Xong", async () => {
    const user = userEvent.setup(), { onClose } = mount();
    await user.click(await screen.findByRole("button", { name: "Xong" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("selling a request from lots with kg left", () => {
  const lot = (id: string, code: string, freeKg: number, productId: string) => ({ id, lotCode: code, raftCode: "B01", harvestDate: "2026-12-22", remainingKg: freeKg, products: [{ productId, remainingKg: freeKg, freeKg }] });
  const first = "529ec3ce-af8f-42f7-a08f-4bab36ba7e91", second = "529ec3ce-af8f-42f7-a08f-4bab36ba7e92";
  beforeEach(() => {
    mocks.orderDetail.mockResolvedValue({ status: "success", data: { id: orderId, harvestPlans: [] } });
    const read = mocks.read.getMockImplementation()!;
    // The request needs about 300 kg; the third lot holds another product.
    mocks.read.mockImplementation(async (action: string, ...rest: unknown[]) => action === "lots"
      ? { status: "success", data: { lots: [lot(first, "LO-1", 200, request().productId), lot(second, "LO-2", 150, request().productId), lot(orderId, "LO-3", 900, planId)], message: null, messageCode: null, orderSheets: [] } } : read(action, ...rest));
  });

  it("enables Nhận đơn only once the ticked lots hold enough kg, and sends those lots", async () => {
    const user = userEvent.setup(); mount();
    expect(await screen.findByText("Lô còn dư: 350 kg")).toBeTruthy(); expect(screen.queryByText("LO-3")).toBeNull();
    const accept = () => screen.getByRole("button", { name: "Nhận đơn" }) as HTMLButtonElement;
    expect(accept().disabled).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: /LO-1/ })); expect(accept().disabled).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: /LO-2/ })); expect(accept().disabled).toBe(false);
    await user.click(accept());
    const dialog = await screen.findByRole("dialog", { name: "Nhận đơn YC000012" });
    mocks.write.mockResolvedValue({ status: "success", data: request({ statusId: 3202 }) });
    await user.click(within(dialog).getByRole("button", { name: "Nhận đơn" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalled());
    expect(mocks.write.mock.calls[0][0]).toBe("accept"); expect(mocks.write.mock.calls[0][1]).toMatchObject({ acceptedCages: 12, harvestLotIds: [first, second] });
    expect((await screen.findByRole("link", { name: /Tạo hóa đơn/ })).getAttribute("href")).toBe(`/sales/invoices/new?order=${orderId}`);
  });
});
