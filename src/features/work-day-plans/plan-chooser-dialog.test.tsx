// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { list: mocks.list, detail: vi.fn() } }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ children, title }: { children: import("react").ReactNode; title: string }) => <section role="dialog" aria-label={title}>{children}</section> }));
import { PlanChooserDialog } from "./plan-chooser-dialog";

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const zone = { id: "z", code: "V01", name: "Vùng 1" };
const plan = (id: string, status: string, workDate: string) => ({ id, code: `KNL${id}`, kind: "Nursery", nurseryAction: "Start", status, workDate, zone, staffing: { present: 1, required: 2 }, nurseryBatch: null, raft: null });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("choosing the plan of a record", () => {
  it("cannot choose a Đủ người plan of today (Chốt lịch trước) or any plan of a later day (Chưa đến ngày làm); a locked plan and a past day keep their old rule", async () => {
    mocks.list.mockResolvedValue({ status: "success", data: [plan("1", "Ready", today), plan("2", "Staffing", "2999-01-01"), plan("3", "Locked", today), plan("4", "Ready", "2020-01-01"), plan("5", "Staffing", "2020-01-01")] });
    render(<PlanChooserDialog kind="Nursery" zoneIds={["z"]} onPick={vi.fn()} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Chọn" })).toHaveLength(5));
    const choose = screen.getAllByRole("button", { name: "Chọn" }) as HTMLButtonElement[];
    expect(choose.map((button) => button.disabled)).toEqual([true, true, false, false, true]);
    expect(choose[0].title).toBe("Chốt lịch trước");
    expect(choose[1].title).toBe("Chưa đến ngày làm");
    expect(choose[4].title).toBe("Kế hoạch chưa đủ người");
    expect(screen.getAllByText("Chốt lịch trước")).toHaveLength(1);
    expect(screen.getAllByText("Chưa đến ngày làm")).toHaveLength(1);
  });
});
