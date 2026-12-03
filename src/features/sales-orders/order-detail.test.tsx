// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const ids = { order: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b05", customer: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a12", invoice: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b07", cash: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b08", qr: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b09" };
const state = vi.hoisted(() => ({ detail: vi.fn(), push: vi.fn(), planDetail: vi.fn(), lots: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner", username: "owner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), orderRepository: { detail: state.detail } }));
vi.mock("@/features/harvest-plans/repository", async (original) => ({
  ...(await original<typeof import("@/features/harvest-plans/repository")>()),
  planRepository: { detail: state.planDetail, eligibleRafts: vi.fn().mockResolvedValue({ status: "success", data: [] }) },
}));
vi.mock("@/features/sales-invoice-editor/repository", async (original) => ({
  ...(await original<typeof import("@/features/sales-invoice-editor/repository")>()),
  invoiceEditorRepository: { lots: state.lots },
}));
import { OrderDetailPanel } from "./order-detail";
import { ToastProvider } from "@/components/ui/toast-provider";

const order = {
  id: ids.order, code: "DH000001", statusId: 4402, status: "Delivering", orderedAt: "2026-11-12T08:00:00+07:00", pickupAt: null,
  customer: { id: ids.customer, code: "KH000001", name: "Thương lái An", phoneNumber: "0900000001" }, walkInCustomer: false, source: "Phone", receivedBy: { id: ids.customer, name: "Chủ" }, createdBy: null,
  note: null, subtotal: 300000, discount: 0, discountDecidedByOwner: false, total: 300000, invoicedTotal: 100000, customerPaid: 50000, advanceLeft: 50000, advanceReserved: true,
  lines: [], progress: [],
  advances: [
    { paymentId: ids.cash, paymentCode: "PT000001", amount: 50000, method: "Cash", statusId: 3602, status: "Completed", paidAt: "2026-11-12T09:00:00+07:00", bankReference: null, collectedBy: null, allocatedToInvoices: 0, reserved: true },
    { paymentId: ids.qr, paymentCode: "PT000002", amount: 70000, method: "OtherTransfer", statusId: 3604, status: "Pending transfer", paidAt: "2026-11-12T10:00:00+07:00", bankReference: null, collectedBy: null, allocatedToInvoices: 0, reserved: true },
  ],
  invoices: [{ id: ids.invoice, code: "HD000001", invoicedAt: "2026-11-12T11:00:00+07:00", total: 100000, statusId: 3501, status: "Completed" }],
  harvestPlans: [], salesReturns: [], purchaseRequest: null, allowedActions: ["Edit", "AddAdvance", "Finish"],
  createdAt: "2026-11-12T08:00:00+07:00", completedAt: null, completedManually: false, cancelledAt: null, cancelReason: null, rowVersion: "v1",
};
const access = { owner: true, username: "owner", view: true, create: true, edit: true, remove: true, exportFile: true, addCustomer: true };

const planId = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b10";
const open = { ...order, statusId: 4401, status: "Draft", invoices: [], advances: [], allowedActions: ["Edit", "Process", "PlanHarvest"] };
const withPlan = { ...open, harvestPlans: [{ id: planId, code: "KHT000001", statusId: 4203, status: "Đang thu", plannedAt: null }] };
const lot = (weighedKg: number | null) => ({ id: ids.qr, lotCode: "L1", cageCount: 10, estimatedKg: 1000, harvestedAt: "2026-11-13T06:00:00+07:00", weighedKg });
const plan = {
  id: planId, code: "KHT000001", statusId: 4203, lines: [{ lot: lot(1250.5) }, { lot: null }], progress: { lines: 2, linesDone: 1, lanes: 0, lanesHarvested: 0, lanesSkipped: 0 },
  staffing: { requiredPeople: 12, confirmed: 9, invited: 0, missing: 3, ready: false },
};
const mountRow = () => render(<ToastProvider><OrderDetailPanel id={ids.order} access={access} onChanged={() => undefined} /></ToastProvider>);

beforeEach(() => {
  state.detail.mockResolvedValue({ status: "success", data: order });
  state.planDetail.mockResolvedValue({ status: "success", data: plan });
  state.lots.mockResolvedValue({ status: "success", data: { lots: [], message: null, messageCode: null } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("lists the invoices and every advance payment in the history, newest first, each code opening its own list", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><OrderDetailPanel id={ids.order} access={access} onChanged={() => undefined} /></ToastProvider>);
  await user.click(await screen.findByRole("tab", { name: "Lịch sử" }));
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map((row) => within(row).getAllByRole("cell")[0].textContent)).toEqual(["HD000001", "PT000002", "PT000001"]);
  expect(within(rows[0]).getByRole("link", { name: "HD000001" }).getAttribute("href")).toBe("/operations/sales-invoice-list?code=HD000001");
  expect(within(rows[2]).getByRole("link", { name: "PT000001" }).getAttribute("href")).toBe("/operations/cash-book?code=PT000001");
  expect(within(rows[2]).getAllByRole("cell").map((cell) => cell.textContent).slice(2, 5)).toEqual(["Tiền ứng - Tiền mặt", "Hoàn thành", "50.000"]);
  expect(within(rows[1]).getByRole("button", { name: "Hiện mã QR" })).toBeTruthy();
});

it("has no button to take an advance: that is done in the order editor", async () => {
  render(<ToastProvider><OrderDetailPanel id={ids.order} access={access} onChanged={() => undefined} /></ToastProvider>);
  await screen.findByRole("button", { name: /Mở phiếu/ });
  expect(screen.queryByRole("button", { name: /Thu tiền ứng/ })).toBeNull();
});

it("shows the returns of the order's invoices as links only, and none when there is no return", async () => {
  state.detail.mockResolvedValue({ status: "success", data: { ...order, salesReturns: [{ id: ids.invoice, code: "TL000001", statusId: 4101 }, { id: ids.cash, code: "TL000002", statusId: 4102 }] } });
  const { unmount } = render(<ToastProvider><OrderDetailPanel id={ids.order} access={access} onChanged={() => undefined} /></ToastProvider>);
  const link = await screen.findByRole("link", { name: "TL000001" });
  expect(link.getAttribute("href")).toBe("/operations/sales-returns?code=TL000001");
  expect(screen.getByRole("link", { name: "TL000002" }).getAttribute("title")).toBe("Đã hủy");
  expect(screen.getByText("Trả hàng bán:")).toBeTruthy();
  unmount();
  state.detail.mockResolvedValue({ status: "success", data: order });
  render(<ToastProvider><OrderDetailPanel id={ids.order} access={access} onChanged={() => undefined} /></ToastProvider>);
  await screen.findByRole("button", { name: /Mở phiếu/ });
  expect(screen.queryByText("Trả hàng bán:")).toBeNull();
});

it("shows where the order stands: the plan, the crew, the rafts harvested, the kg weighed and the invoice", async () => {
  state.detail.mockResolvedValue({ status: "success", data: withPlan });
  mountRow();
  const strip = await screen.findByRole("list", { name: "Tiến độ của đơn đặt hàng" });
  await within(strip).findByText("9/12");
  expect(within(strip).getByRole("link", { name: "KHT000001" }).getAttribute("href")).toBe("/farming/harvest-plans?code=KHT000001");
  expect(within(strip).getByText("1/2 bè")).toBeTruthy();
  expect(within(strip).getByText("1.250,5 kg")).toBeTruthy();
  expect(within(strip).getByText("Chưa lập")).toBeTruthy();
});

it("leads with Lập kế hoạch thu hoạch when there is no plan, and keeps Tạo hóa đơn off until weighed lots exist", async () => {
  const user = userEvent.setup();
  state.detail.mockResolvedValue({ status: "success", data: open });
  mountRow();
  await user.click(await screen.findByRole("button", { name: /Lập kế hoạch thu hoạch/ }));
  expect(state.push).toHaveBeenCalledWith(`/farming/harvest-plans/new?order=${ids.order}`);
  expect((screen.getByRole("button", { name: /Tạo hóa đơn/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: /Mở kế hoạch/ })).toBeNull();
});

it("leads with Mở kế hoạch once the order has a plan and nothing weighed yet", async () => {
  const user = userEvent.setup();
  state.detail.mockResolvedValue({ status: "success", data: withPlan });
  mountRow();
  await user.click(await screen.findByRole("button", { name: /Mở kế hoạch/ }));
  expect(state.push).toHaveBeenCalledWith("/farming/harvest-plans?code=KHT000001");
  expect(screen.queryByRole("button", { name: /Lập kế hoạch thu hoạch/ })).toBeNull();
  expect((screen.getByRole("button", { name: /Tạo hóa đơn/ }) as HTMLButtonElement).disabled).toBe(true);
});

it("keeps Lập kế hoạch thu hoạch in the lead while only other weighed lots wait, and still lets the invoice take them", async () => {
  const user = userEvent.setup();
  // A weighed lot of another raft or order: an invoice may take it, but it does not plan this order's harvest.
  state.lots.mockResolvedValue({ status: "success", data: { lots: [{ id: ids.qr, remainingKg: 300 }], message: null, messageCode: null } });
  state.detail.mockResolvedValue({ status: "success", data: open });
  mountRow();
  await waitFor(() => expect((screen.getByRole("button", { name: /Tạo hóa đơn/ }) as HTMLButtonElement).disabled).toBe(false));
  expect(screen.getByRole("button", { name: /Lập kế hoạch thu hoạch/ })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Tạo hóa đơn/ }));
  expect(state.push).toHaveBeenCalledWith(`/sales/invoices/new?order=${ids.order}`);
});

it("has no stage button once the order has its invoice, and shows delivered against ordered in red when it ended short", async () => {
  const line = { id: ids.cash, productId: ids.qr, productCode: "SP000001", productName: "Hàu sữa", unitName: "kg", factor: 1, quantity: 100, deliveredQuantity: 90, unitPrice: 50000, listPrice: 50000, amount: 5000000, note: null };
  state.detail.mockResolvedValue({ status: "success", data: { ...order, statusId: 4403, status: "Completed", allowedActions: [], lines: [line] } });
  mountRow();
  const cell = await screen.findByText("90/100");
  expect(cell.getAttribute("title")).toBe("Giao chưa đủ số lượng đặt");
  expect(screen.queryByRole("button", { name: /Tạo hóa đơn|Mở kế hoạch|Lập kế hoạch/ })).toBeNull();
  expect(state.lots).not.toHaveBeenCalled();
});

it("lists the weighing sheets of the order in their own subtab, every code a link, and says so when there is none", async () => {
  const user = userEvent.setup();
  const sheet = (n: number, over: object = {}) => ({ sheetId: `0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b4${n}`, sheetCode: `TH-B1-20261113-P${n}`, lotId: ids.qr, lotCode: "TH-B1-20261113", zoneId: null, zoneCode: null, harvestedAt: "2026-11-13T06:00:00+07:00",
    weighedAt: "2026-11-13T09:30:00+07:00", cageCount: 12, weighedKg: 612.5, products: [], stage: "Agreed", invoiceCode: null, canInvoice: true, ...over });
  state.detail.mockResolvedValue({ status: "success", data: { ...order, sheets: [sheet(1), sheet(2, { weighedKg: null, weighedAt: null, stage: "Weighing", canInvoice: false, cageCount: 3 }), sheet(3, { invoiceCode: "HD000001", canInvoice: false })] } });
  mountRow();
  await user.click(await screen.findByRole("tab", { name: "Phiếu cân" }));
  const table = screen.getByRole("table", { name: "Phiếu cân của đơn đặt hàng" });
  const rows = within(table).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent));
  expect(rows).toEqual([
    ["TH-B1-20261113-P1", "TH-B1-20261113", "13/11/2026 09:30", "12", "612,5", "Thương lái đã đồng ý", "—"],
    ["TH-B1-20261113-P2", "TH-B1-20261113", "—", "3", "—", "Đang cân", "—"],
    ["TH-B1-20261113-P3", "TH-B1-20261113", "13/11/2026 09:30", "12", "612,5", "Đã lập hóa đơn", "HD000001"],
  ]);
  expect(within(table).getByRole("link", { name: "TH-B1-20261113-P1" }).getAttribute("href")).toBe("/farming/harvest-lots?code=TH-B1-20261113&weigh=1");
  expect(within(table).getAllByRole("link", { name: "TH-B1-20261113" })[0].getAttribute("href")).toBe("/farming/harvest-lots?code=TH-B1-20261113");
  expect(within(table).getByRole("link", { name: "HD000001" }).getAttribute("href")).toBe("/operations/sales-invoice-list?code=HD000001");
  cleanup();
  state.detail.mockResolvedValue({ status: "success", data: { ...order, sheets: [] } });
  mountRow();
  await user.click(await screen.findByRole("tab", { name: "Phiếu cân" }));
  expect(screen.getByText("Chưa có phiếu cân nào cho đơn này.")).toBeTruthy();
});
