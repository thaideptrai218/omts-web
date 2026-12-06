// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/features/cycles-api/repository", () => ({ readCycles: state.read }));
import { NurserySeedingNotice } from "./nursery-seeding-notice";

const zones = [{ id: "z1", code: "KV01", name: "Ngọc Vừng" }, { id: "z2", code: "KV02", name: "Minh Châu" }];
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("names the chosen batch and its zone, and can be dismissed", async () => {
  state.read.mockImplementation(async (query: { zoneId: string }) => ({ status: "success", data: query.zoneId === "z2" ? [{ id: "b1", code: "NU000007", name: "Hàu giống", productName: "Hàu sữa", remaining: 9500 }] : [] }));
  const dismiss = vi.fn();
  render(<NurserySeedingNotice batchId="b1" zones={zones} onDismiss={dismiss} />);
  expect(await screen.findByText("Đang chọn đợt ươm NU000007 để thả giống")).toBeTruthy();
  expect(screen.getByText("Hàu sữa · còn 9.500 mảnh (ước tính) · Vùng KV02 · Minh Châu")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Bỏ chọn" }));
  expect(dismiss).toHaveBeenCalledTimes(1);
});

it("stays a generic instruction when the batch cannot be read", async () => {
  state.read.mockResolvedValue({ status: "error", httpStatus: 500, uncertain: false });
  render(<NurserySeedingNotice batchId="b1" zones={zones} onDismiss={() => {}} />);
  expect(await screen.findByText("Đang chọn một đợt ươm để thả giống")).toBeTruthy();
  expect(screen.getByText(/Mở bè cần thả giống, vào tab Chu kỳ nuôi/)).toBeTruthy();
});
