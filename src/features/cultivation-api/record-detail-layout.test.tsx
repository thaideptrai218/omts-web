// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/employee-api/use-employee-types", () => ({ useEmployeeKinds: () => (id: string) => id === "a" ? "Staff" : id === "b" ? "SeasonalWorker" : undefined }));
import { RecordDetailBody } from "./record-detail-layout";

afterEach(cleanup);
const crew = [
  { id: "a", code: "NV01", name: "An", attendance: "Done" as const, work: { checkedInAt: "2026-11-29T01:18:00+07:00", checkedOutAt: "2026-11-29T04:54:00+07:00", minutes: 216 } },
  { id: "b", code: "TV02", name: "Bình", attendance: "Working" as const, work: { checkedInAt: "2026-11-29T05:00:00+07:00" } },
  { id: "c", name: "Chi", attendance: "NotCheckedIn" as const },
  { id: "d", name: "Dũng" },
];
const tiles = [{ label: "Số lượng", value: "1.000 mảnh" }, { label: "Làn", value: "1–3" }, { label: "Ngày thả", value: "29/11/2026" }, { label: "Người làm", value: "4 người" }];
const photos = [{ photos: [{ id: "p1", url: "/p1.jpg", label: "Ảnh 1" }] }];
function mount(props: Partial<Parameters<typeof RecordDetailBody>[0]> = {}) {
  const onClose = vi.fn(), onEdit = vi.fn();
  render(<RecordDetailBody label="Lần thả giống" tiles={tiles} map={<p>Bản đồ làn</p>} source={[["Lô giống", "LG01"], ["Phiếu nhập", null]]} sourceTitle="Nguồn giống"
    facts={[["Người ghi nhận", "Lan"]]} photos={photos} crew={crew} history={<p>Bảng lịch sử</p>} onClose={onClose} onEdit={onEdit} {...props} />);
  return { onClose, onEdit };
}

describe("RecordDetailBody", () => {
  it("opens on Thông tin with four tiles, the map, the fact cards and a narrow photo column, hiding facts without a value", () => {
    mount();
    expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual(["Thông tin", "Người làm (4)", "Lịch sử"]);
    expect(screen.getByRole("tab", { name: "Thông tin" }).getAttribute("aria-selected")).toBe("true");
    expect([...screen.getByLabelText("Số liệu chính").querySelectorAll("dt")].map(term => term.textContent)).toEqual(["Số lượng", "Làn", "Ngày thả", "Người làm"]);
    expect(screen.getByText("Bản đồ làn")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Nguồn giống" }).textContent).toContain("LG01");
    expect(screen.queryByText("Phiếu nhập")).toBeNull();
    expect(screen.getByRole("region", { name: "Ghi nhận" }).textContent).toContain("Lan");
    expect(screen.getByRole("region", { name: "Ảnh ghi nhận" })).toBeTruthy();
    expect(screen.queryByText("Bảng lịch sử")).toBeNull();
  });

  it("lists the crew with their kind and attendance, and a dash where attendance says nothing", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "Người làm (4)" }));
    const table = screen.getByRole("table", { name: "Người làm" });
    expect([...table.querySelectorAll("th")].map(cell => cell.textContent)).toEqual(["Mã", "Nhân viên", "Loại", "Vào", "Ra", "Giờ / Ca"]);
    const rows = [...table.querySelectorAll("tbody tr")].map(row => [...row.querySelectorAll("td")].map(cell => cell.textContent));
    expect(rows[0]).toEqual(["NV01", "An", "Nội bộ", "01:18", "04:54", "3 giờ 36 phút"]);
    expect(rows[1]).toEqual(["TV02", "Bình", "Thời vụ", "05:00", "Đang làm", "—"]);
    expect(rows[2]).toEqual(["—", "Chi", "—", "Chưa điểm danh", "—", "—"]);
    expect(rows[3]).toEqual(["—", "Dũng", "—", "—", "—", "—"]);
    expect(screen.getByRole("link", { name: "An" }).getAttribute("href")).toContain("/employees?recordId=a");
  });

  it("mounts the history only when its tab is opened", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "Lịch sử" }));
    expect(screen.getByText("Bảng lịch sử")).toBeTruthy();
  });

  it("puts Chỉnh sửa and Đóng on the right of the footer and offers no Lịch sử link there", () => {
    const { onClose, onEdit } = mount();
    const footer = screen.getByRole("button", { name: "Đóng" }).closest("footer")!;
    expect([...footer.querySelectorAll("button")].map(button => button.textContent)).toEqual(["Đóng", "Chỉnh sửa"]);
    expect(within(footer).queryByText("Lịch sử")).toBeNull();
    fireEvent.click(within(footer).getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.click(within(footer).getByRole("button", { name: "Đóng" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows the plus tile for photos only when the record can be edited", () => {
    const { onEdit } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    cleanup();
    mount({ onEdit: undefined });
    expect(screen.queryByRole("button", { name: "Thêm ảnh" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
  });

  it("says so when the record carries no crew information or an empty crew", () => {
    mount({ crew: undefined });
    expect(screen.getByRole("tab", { name: "Người làm" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Người làm" }));
    expect(screen.getByText("Bản ghi này không có thông tin người làm.")).toBeTruthy();
    cleanup();
    mount({ crew: [] });
    fireEvent.click(screen.getByRole("tab", { name: "Người làm (0)" }));
    expect(screen.getByText("Chưa có người làm được ghi nhận.")).toBeTruthy();
  });
});
