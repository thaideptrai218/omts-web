// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ products: vi.fn(), write: vi.fn() }));
const raftId = "00000000-0000-4000-8000-0000000000a1", zoneId = "00000000-0000-4000-8000-000000000001", cycleId = "00000000-0000-4000-8000-0000000000c1";
vi.mock("./repository", () => ({ writeCycle: mocks.write, readCycles: vi.fn() }));
vi.mock("@/features/products/repository", () => ({ productRepository: { all: mocks.products } }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ children, title }: { children: ReactNode; title: string }) => <section role="dialog" aria-label={title}>{children}</section> }));
import { CycleStartDialog } from "./cycle-start-dialog";

const products = [{ id: "00000000-0000-4000-8000-0000000000d1", code: "SP000001", name: "Hàu múp", statusId: 101 }, { id: "00000000-0000-4000-8000-0000000000d2", code: "SP000002", name: "Hàu sữa", statusId: 101 },
  { id: "00000000-0000-4000-8000-0000000000d3", code: "SP000003", name: "Hàu cũ", statusId: 102 }];
const kindName = "Loại hàu nuôi *";
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
function mount() {
  const onStarted = vi.fn();
  render(<CycleStartDialog raftId={raftId} raftCode="B1-11" zoneId={zoneId} zoneLabel="DEMO-01 · Vùng ươm" onClose={vi.fn()} onStarted={onStarted} />);
  return onStarted;
}
const fill = async () => {
  fireEvent.change(await screen.findByRole("combobox", { name: kindName }), { target: { value: products[0].id } });
  fireEvent.change(screen.getByLabelText("Sản lượng dự kiến (kg) *"), { target: { value: "2000" } });
};

beforeEach(() => {
  mocks.products.mockResolvedValue({ status: "success", data: products });
  mocks.write.mockResolvedValue({ status: "success", data: { cycle: { id: cycleId } } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Bắt đầu chu kỳ nuôi", () => {
  it("lists the oyster kinds in use and leaves nothing picked", async () => {
    mount();
    const select = await screen.findByRole("combobox", { name: kindName }) as HTMLSelectElement;
    expect(screen.getByRole("option", { name: "Hàu múp" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Hàu sữa" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Hàu cũ" })).toBeNull();
    expect(select.value).toBe("");
    expect((screen.getByLabelText("Bè nuôi") as HTMLInputElement).value).toBe("B1-11");
    expect((screen.getByLabelText("Vùng nuôi") as HTMLInputElement).readOnly).toBe(true);
    // The cycle is bound to a kind, not to one nursery batch: there is no batch picker.
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByRole("combobox", { name: /Đợt ươm/ })).toBeNull();
    expect(mocks.products).toHaveBeenCalledTimes(1);
  });

  it("says no oyster kind is in use and points to the product catalogue", async () => {
    mocks.products.mockResolvedValue({ status: "success", data: [products[2]] });
    mount();
    expect(await screen.findByText("Chưa có loại hàu nào đang sử dụng")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở Sản phẩm" }).getAttribute("href")).toBe("/sales/products");
    expect((screen.getByRole("button", { name: "Tiếp tục" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("asks for the oyster kind and the yield before the review step", async () => {
    mount(); await screen.findByRole("combobox", { name: kindName });
    click("Tiếp tục");
    expect(screen.getByText("Bước 1/2 · Thông tin chu kỳ")).toBeTruthy();
    const alerts = screen.getAllByRole("alert").map(alert => alert.textContent);
    expect(alerts).toEqual(expect.arrayContaining([expect.stringContaining("Chọn loại hàu nuôi"), expect.stringContaining("sản lượng dự kiến lớn hơn 0")]));
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("blocks Tiếp tục while a number is beyond its limit and names the limit", async () => {
    mount(); await fill();
    const next = () => screen.getByRole("button", { name: "Tiếp tục" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("Sản lượng dự kiến (kg) *"), { target: { value: "1231231313" } });
    expect(screen.getByRole("alert").textContent).toContain("tối đa 1.000.000 kg");
    expect(next().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Sản lượng dự kiến (kg) *"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText(/Số mảnh giống dự kiến/), { target: { value: "10000001" } });
    expect(screen.getByRole("alert").textContent).toContain("từ 1 đến 10.000.000");
    expect(next().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Số mảnh giống dự kiến/), { target: { value: "10000000" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(next().disabled).toBe(false);
  });

  it("stays on step 1 when the optional pieces are not a number", async () => {
    mount(); await fill();
    fireEvent.change(screen.getByLabelText(/Số mảnh giống dự kiến/), { target: { value: "abc" } });
    click("Tiếp tục");
    expect(screen.getByText("Bước 1/2 · Thông tin chu kỳ")).toBeTruthy();
  });

  it("reviews, then sends the multipart start for the raft with the oyster kind and reports the new cycle", async () => {
    const onStarted = mount(); await fill(); click("Tiếp tục");
    expect(screen.getByText("Bước 2/2 · Xem lại và xác nhận")).toBeTruthy();
    expect(screen.getByText("Hàu múp")).toBeTruthy(); expect(screen.getByText("2.000 kg")).toBeTruthy();
    expect(mocks.write).not.toHaveBeenCalled();
    click("Xác nhận bắt đầu chu kỳ");
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(cycleId));
    const [action, id, form] = mocks.write.mock.calls[0] as [string, string, FormData];
    expect([action, id]).toEqual(["start", raftId]);
    expect(form.get("productId")).toBe(products[0].id); expect(form.has("nurseryBatchId")).toBe(false); expect(form.get("targetYieldKg")).toBe("2000");
    expect(form.get("startDate")).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(form.has("photos")).toBe(false);
  });

  it("sends the optional expected seed pieces and the note along with the start", async () => {
    mount(); await fill();
    fireEvent.change(screen.getByLabelText(/Số mảnh giống dự kiến/), { target: { value: "9500" } });
    fireEvent.change(screen.getByLabelText("Ghi chú"), { target: { value: "  Vụ đông  " } });
    click("Tiếp tục"); click("Xác nhận bắt đầu chu kỳ");
    await waitFor(() => expect(mocks.write).toHaveBeenCalled());
    const form = mocks.write.mock.calls[0][2] as FormData;
    expect(form.get("expectedSeedQuantity")).toBe("9500"); expect(form.get("note")).toBe("Vụ đông");
  });

  it("sends a refusal about the oyster kind back to step 1, at the kind field", async () => {
    mocks.write.mockResolvedValue({ status: "error", httpStatus: 400, code: "MSG-GEN-01", problem: { field: "ProductId", hint: "Loại hàu này không còn được bán. Hãy chọn loại hàu khác." }, uncertain: false });
    const onStarted = mount(); await fill(); click("Tiếp tục"); click("Xác nhận bắt đầu chu kỳ");
    await waitFor(() => expect(screen.getByText("Bước 1/2 · Thông tin chu kỳ")).toBeTruthy());
    expect(screen.getByRole("alert").textContent).toContain("Loại hàu này không còn được bán");
    expect(onStarted).not.toHaveBeenCalled();
  });

  it("tells the user the raft already has an open cycle without blaming a field", async () => {
    mocks.write.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-06", problem: { reasonCode: "CYCLE_ALREADY_OPEN" }, uncertain: false });
    const onStarted = mount(); await fill(); click("Tiếp tục"); click("Xác nhận bắt đầu chu kỳ");
    expect(await screen.findByText(/Bè này đã có chu kỳ đang mở/)).toBeTruthy();
    expect(onStarted).not.toHaveBeenCalled();
  });
});
