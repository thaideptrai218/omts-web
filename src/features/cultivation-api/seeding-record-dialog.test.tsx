// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("./records-shared", async importOriginal => ({ ...await importOriginal<typeof import("./records-shared")>(), seedRepo: { read }, useAllowed: () => () => true }));
vi.mock("@/features/employee-api/use-employee-types", () => ({ useEmployeeKinds: () => () => "Staff" }));
vi.mock("@/features/history/record-history", () => ({ RecordHistoryList: () => <p>Bảng lịch sử</p> }));
vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: ({ planId }: { planId: string }) => <div role="dialog" aria-label="Kế hoạch ngày làm">{planId}</div> }));
vi.mock("./records-seeding-form", () => ({ SeedingForm: () => <p>Biểu mẫu sửa lần thả</p> }));
import { seedingList } from "./records-contracts";
import { SeedingRecordDialog } from "./seeding-record-dialog";

const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const data = seedingList.parse({
  cycleId: guid(1), raftId: guid(2), raftCode: "B1", cycleRowVersion: "v", laneCount: 4, seededCount: 3, notSeededLanes: [4], canRecord: true, canMarkComplete: false,
  lanes: [{ laneNumber: 1, state: "Growing", seededPercent: 100 }, { laneNumber: 2, state: "Growing", seededPercent: 100 }, { laneNumber: 3, state: "Growing", seededPercent: 100 }, { laneNumber: 4, state: "NotSeeded" }],
  records: [{ id: guid(3), cycleId: guid(1), raftId: guid(2), raftCode: "B1", seedingDate: "2026-11-29", quantity: 12000, laneNumbers: [2, 3], recordedAt: "2026-11-29T08:00:00+07:00", canCorrect: true, rowVersion: "r",
    recordedByName: "Lan", responsibleName: "Minh", workDayPlanId: guid(9), workDayPlanCode: "KNL000012", issueCode: "XK01",
    seedLot: { id: guid(4), code: "LG01", receiptCode: "PN01", supplierName: "NCC A", unit: "mảnh", itemName: "Hàu giống", itemCode: "VT01" },
    crew: [{ id: guid(5), code: "NV01", name: "An" }, { id: guid(6), name: "Bình" }] }],
});
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows a seeding session in the shared layout: header with status and plan chip, lane map, source, crew and a Chỉnh sửa footer", async () => {
  read.mockResolvedValue({ status: "success", data });
  const onClose = vi.fn();
  render(<SeedingRecordDialog recordId={guid(3)} zoneId="z" raftId={guid(2)} cycleId={guid(1)} onClose={onClose} />);
  expect(await screen.findByRole("heading", { name: "Lần thả giống · 29/11/2026" })).toBeTruthy();
  expect(screen.getByText("Đang thả giống")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Mở kế hoạch KNL000012" })).toBeTruthy();
  const map = screen.getByRole("region", { name: "Sơ đồ làn" });
  expect([...map.querySelectorAll("[data-lane]")].map(cell => cell.getAttribute("data-kind"))).toEqual(["Growing", "this", "this", "NotSeeded"]);
  const source = screen.getByRole("region", { name: "Nguồn giống" });
  for (const text of ["LG01", "PN01", "NCC A", "XK01"]) expect(source.textContent).toContain(text);
  expect(screen.getByRole("region", { name: "Ghi nhận" }).textContent).toContain("Minh");
  expect(screen.getByRole("tab", { name: "Người làm (2)" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Mở kế hoạch KNL000012" }));
  expect(screen.getByRole("dialog", { name: "Kế hoạch ngày làm" }).textContent).toBe(guid(9));
  fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
  expect(await screen.findByText("Biểu mẫu sửa lần thả")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it("is read-only once the cycle completed seeding: no Chỉnh sửa, a note instead", async () => {
  read.mockResolvedValue({ status: "success", data: { ...data, seedingCompletedOn: "2026-11-30" } });
  render(<SeedingRecordDialog recordId={guid(3)} zoneId="z" raftId={guid(2)} cycleId={guid(1)} onClose={vi.fn()} />);
  await waitFor(() => expect(screen.getByText("Đã hoàn tất thả giống")).toBeTruthy());
  expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("chỉ được xem");
  expect(within(screen.getByRole("tablist")).getAllByRole("tab")).toHaveLength(3);
});
