// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/features/employee-api/use-employee-types", () => ({ useEmployeeKinds: () => () => "SeasonalWorker" }));
vi.mock("./nursery-history-tab", () => ({ NurseryHistoryTab: () => <p>Lịch sử mẻ</p> }));
import { nurseryDetailSchema } from "./contracts";
import { NurseryBatchView } from "./nursery-batch-view";

afterEach(cleanup);
const batch = nurseryDetailSchema.parse({ id: "n", code: "NU01", zoneId: "z", zoneCode: "KV01", zoneName: "Vùng 1", quantityIn: 1000, startDate: "2026-11-01", daysNursing: 13, statusId: 4002, status: "Completed",
  rowVersion: "v1", survivors: 900, seeded: 400, remaining: 500, recordedByName: "Lan", responsibleName: "Minh", seedLot: { id: "lot", code: "PN1-1", receiptCode: "PN01", supplierName: "NCC A", itemName: "Giống hàu", unit: "con" },
  crew: [{ id: "00000000-0000-4000-8000-000000000005", code: "NV01", name: "An" }], startPhotos: [{ id: "p", url: "/p.jpg" }] });

it("shows the zone line instead of a lane map, the four tiles and the purchase it came from", () => {
  render(<NurseryBatchView batch={batch} onClose={vi.fn()} onEdit={vi.fn()} />);
  expect(screen.getByText(/Vùng ươm:/).textContent).toContain("KV01 · Vùng 1");
  expect(screen.queryByRole("region", { name: "Sơ đồ làn" })).toBeNull();
  expect([...screen.getByLabelText("Số liệu chính").querySelectorAll("dt")].map(term => term.textContent)).toEqual(["Số mảnh", "Ngày bắt đầu", "Còn sống", "Người làm"]);
  expect(screen.getByLabelText("Số liệu chính").textContent).toContain("900 mảnh");
  expect(screen.getByRole("region", { name: "Nguồn giống" }).textContent).toContain("PN01");
  expect(screen.getByRole("region", { name: "Nguồn giống" }).textContent).toContain("NCC A");
  expect(screen.getByRole("tab", { name: "Người làm (1)" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
});

it("says the survivors are not known while the batch is still nursing", () => {
  render(<NurseryBatchView batch={nurseryDetailSchema.parse({ ...batch, statusId: 4001, status: "Nursing", survivors: null })} onClose={vi.fn()} />);
  expect(screen.getByLabelText("Số liệu chính").textContent).toContain("Chưa có");
  expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
});
