// @vitest-environment jsdom
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const save = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: vi.fn() }) }));
vi.mock("./service", async importOriginal => ({ ...await importOriginal<typeof import("./service")>(), nurseryService: { save } }));
import { nurseryDetailSchema } from "./contracts";
import { NurseryEditForm, type NurseryEditGuard } from "./nursery-edit-form";

const batch = nurseryDetailSchema.parse({ id: "n", code: "NU01", zoneId: "z", zoneCode: "KV01", zoneName: "Vùng 1", quantityIn: 95000,
  startDate: "2026-11-01", daysNursing: 13, statusId: 4001, status: "Nursing", rowVersion: "v1", canEdit: true,
  seedLot: { id: "lot", code: "PN1-1", itemName: "Giống hàu", unit: "con" } });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function mount() {
  return render(<NurseryEditForm batch={batch} onClose={vi.fn()} onSaved={vi.fn()} onReload={vi.fn()} leaveRef={createRef<NurseryEditGuard>()}
    guard={{ dirty: { current: false }, pending: { current: false }, leave: vi.fn(), dialog: undefined }} />);
}
describe("nursery edit immutable zone and raw quantity", () => {
  it("shows the region as text and supports grouped typing, deletion and decimals", () => {
    mount();
    expect(screen.getByText("KV01 · Vùng 1")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: /Vùng/ })).toBeNull();
    const input = screen.getByLabelText("Số mảnh vào ươm") as HTMLInputElement;
    for (const [value, shown] of [["95000", "95.000"], ["9500", "9.500"], ["", ""], ["95,00", "95,00"], ["95,", "95"]]) {
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
      expect(input.value).toBe(shown);
    }
    expect(save).not.toHaveBeenCalled();
  });
  it("parses only when saving and never includes a replacement zone in the payload", async () => {
    save.mockResolvedValue({ status: "success", data: batch });
    mount();
    fireEvent.change(screen.getByLabelText("Số mảnh vào ươm"), { target: { value: "95000,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [action, zoneId, form] = save.mock.calls[0] as [string, string, FormData];
    expect(action).toBe("update"); expect(zoneId).toBe("z");
    expect(form.get("quantity")).toBe("95000.5");
    expect(form.has("zoneId")).toBe(false);
  });
  it("shows the stored crew read-only and leaves the crew and the person in charge as they are when saving", async () => {
    const withCrew = nurseryDetailSchema.parse({ ...batch, responsibleAccountId: "00000000-0000-4000-8000-000000000009", responsibleName: "Lan",
      crew: [{ id: "00000000-0000-4000-8000-000000000001", name: "An" }, { id: "00000000-0000-4000-8000-000000000002", name: "Bình" }], workDayPlanId: "plan-1", workDayPlanCode: "KNL000012" });
    save.mockResolvedValue({ status: "success", data: withCrew });
    render(<NurseryEditForm batch={withCrew} onClose={vi.fn()} onSaved={vi.fn()} onReload={vi.fn()} leaveRef={createRef<NurseryEditGuard>()} guard={{ dirty: { current: false }, pending: { current: false }, leave: vi.fn(), dialog: undefined }} />);
    expect(screen.getByText("2 người")).toBeTruthy();
    expect(screen.getByText(/An, Bình/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mở kế hoạch KNL000012" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Người phụ trách" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Số mảnh vào ươm"), { target: { value: "90000" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const form = (save.mock.calls[0] as [string, string, FormData])[2];
    expect(form.has("crew")).toBe(false);
    expect(form.has("replaceCrew")).toBe(false);
    expect(form.get("responsibleAccountId")).toBe("00000000-0000-4000-8000-000000000009");
  });
});
