import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { provenancePageSchema } from "@/server/public/origin-page-schema";
import { originCopy } from "./origin-copy";
import { formatOriginDate, mapHref, safeWebHref, telHref } from "./origin-format";
import { OriginPageView } from "./origin-page-view";
import { OriginStatePanel } from "./origin-state-panel";

const cooperative = { fullName: "HTX Nuôi trồng Thủy sản Trung Nam", shortName: "HTX Trung Nam", phoneNumber: "0258 3812 345", website: "javascript:alert(1)", certifications: [{ name: "VietGAP", state: "Valid", expiryDate: "2027-01-31" }] };
const published = {
  lotCode: "B03-20261026", products: ["Hàu sữa"], originState: "Published",
  origin: {
    harvestDate: "2026-10-26", raftCode: "B03", zoneName: "Vùng nuôi 1", map: { latitude: 21.05, longitude: 107.45, source: "Raft" },
    seedings: [{ seedingDate: "2026-05-20", seedItemName: "Giống hàu sữa" }], daysOfFarming: 159,
    harvestPhotoUrls: ["/origin/photo?k=a%2Fb%2Fc.jpg&e=1&s=" + "a".repeat(64), "https://blob.example/x.jpg"], raftPhotoUrls: [],
  },
};
const withdrawn = { lotCode: "B05-20261024", products: ["Hàu múp"], originState: "Withdrawn", withdrawalDate: "2026-10-27", message: "HTX Trung Nam đã thu hồi thông tin nguồn gốc của lô B05-20261024 vào ngày 27/10/2026.", origin: null };
const page = (over: Record<string, unknown> = {}) => provenancePageSchema.parse({
  language: "vi", status: "Ok", invoice: { code: "HD000124", date: "2026-10-28" }, cooperative, lots: [published, withdrawn], ...over,
});
const html = (p = page()) => renderToStaticMarkup(<OriginPageView page={p} />);

describe("OriginPageView", () => {
  it("shows invoice, lots, state as text and journey from the API data only", () => {
    const out = html();
    expect(out).toContain("Hóa đơn HD000124");
    expect(out).toContain("28/10/2026");
    expect(out).toContain("Lô B03-20261026");
    expect(out).toContain("Đang hiệu lực");
    expect(out).toContain("Đã rút thông tin nguồn gốc");
    expect(out).toContain("159 ngày");
    expect(out).toContain("Giống hàu sữa");
    expect(out).toContain("3. Thu hoạch");
    expect(out).not.toContain('role="tab');
    expect(out).toContain("Đơn vị nuôi trồng");
    expect(out).toContain("HTX Trung Nam đã thu hồi thông tin nguồn gốc của lô B05-20261024");
    expect(out).not.toMatch(/lý do|reason/iu);
  });

  it("gives photos meaningful alt text and lazy loading, and landmarks", () => {
    const out = html();
    expect(out).toContain('aria-label="Phóng to ảnh: Thu hoạch ngày 26/10/2026, ảnh 1"');
    expect(out.match(/aria-label="Phóng to ảnh: Thu hoạch[^>]*><img[^>]*loading="lazy"/gu)?.length).toBe(2);
    expect(out).toContain('id="noi-dung"');
    expect(out).toContain('href="#noi-dung"');
    expect(out).toContain("<main");
    expect(out).not.toContain("English");
  });

  it("lists every care log and water measurement of a lot on the same page", () => {
    const water = Array.from({ length: 8 }, (_, i) => ({ date: `2026-0${i + 1}-15`, ph: 8, salinity: 30, temperature: 25, withinThreshold: true }));
    const farm = { raftLaneCount: 10, lotLaneCount: 2, care: [{ date: "2026-06-01", type: "Cleaning", photoUrls: [] }], water, nurseries: [], seedings: [] };
    const out = html(page({ lots: [{ ...published, origin: { ...published.origin, farm } }] }));
    expect(out).toContain("8 lần đo");
    expect(out).toContain("15/01/2026");
    expect(out).toContain("Chất lượng nước trong vụ");
  });

  it("shows each stage from the seed source to the handover, with the seed supplier as the place of origin", () => {
    const seeding = { seedingDate: "2026-05-20", seedItemName: "Giống hàu sữa", supplierName: "Trại giống A", supplierTaxCode: "0101234567", seedLotCode: "PN000001-1", receivedDate: "2026-05-18", laneNumbers: [1, 2] };
    const farm = { raftLaneCount: 10, lotLaneCount: 2, care: [], water: [], seedings: [], nurseries: [{ startDate: "2026-05-01", completedOn: "2026-05-19", photoUrls: [], code: "NU000001", zoneName: "Vùng ươm 1" }] };
    const weighings = [{ sheetCode: "B03-20261026-P1", weighedAt: "2026-10-26T01:30:00+00:00" }];
    const out = html(page({ lots: [{ ...published, origin: { ...published.origin, seedings: [seeding], farm, weighings } }] }));

    for (const heading of ["1. Nguồn giống", "2. Ươm giống", "3. Thả giống", "4. Thu hoạch", "5. Cân hàng và bàn giao"]) expect(out).toContain(heading);
    expect(out).toContain("Trại giống A (Mã số doanh nghiệp: 0101234567)");
    for (const value of ["PN000001-1", "18/05/2026", "NU000001", "Vùng ươm 1", "1, 2", "B03-20261026-P1", "26/10/2026 08:30", "Cảng cá Đặc khu Vân Đồn, TP Quảng Ninh", "Tùy theo cách bảo quản của thương lái"]) {
      expect(out).toContain(value);
    }
  });

  it("says the sale time is not recorded when the invoice has no weighing sheet", () => {
    expect(html()).toMatch(/Giờ bán \(hoàn thành cân\)<\/dt><dd>Chưa có thông tin/u);
  });

  it("drops unsafe website links but keeps the phone as a tel link", () => {
    const out = html();
    expect(out).not.toContain("javascript:");
    expect(out).toContain('href="tel:02583812345"');
  });

  it("renders a cancelled invoice as cooperative block plus the API message only", () => {
    const out = html(page({ status: "Cancelled", invoice: null, lots: [], message: "Hóa đơn này đã bị hủy nên không hiển thị thông tin nguồn gốc." }));
    expect(out).toContain("Hóa đơn đã hủy");
    expect(out).toContain("đã bị hủy nên không hiển thị");
    expect(out).not.toContain("Lô B03");
  });

  it("renders NoLots with the API message", () => {
    const out = html(page({ status: "NoLots", lots: [], message: "Hóa đơn này không có thông tin nguồn gốc để hiển thị." }));
    expect(out).toContain("Chưa có thông tin nguồn gốc để hiển thị");
  });
});

describe("OriginStatePanel", () => {
  const panel = (problem: Parameters<typeof OriginStatePanel>[0]["problem"], extra = {}) =>
    renderToStaticMarkup(<OriginStatePanel problem={problem} copy={originCopy()} retryHref="/origin/T" {...extra} />);
  it("offers retry for transient problems only", () => {
    expect(panel("unavailable")).toContain("Thử lại");
    expect(panel("rate-limited")).toContain("Thử lại");
    expect(panel("invalid-token")).not.toContain("Thử lại");
    expect(panel("not-found")).not.toContain("Thử lại");
  });
  it("uses the backend message for not-found and never leaks the backend origin", () => {
    const out = panel("not-found", { backendMessage: "Không tìm thấy hóa đơn của mã QR này." });
    expect(out).toContain("Không tìm thấy hóa đơn của mã QR này.");
    expect(panel("unavailable")).not.toMatch(/127\.0\.0\.1|localhost/u);
  });
});

describe("format helpers", () => {
  it("formats dates and links safely", () => {
    expect(formatOriginDate("2026-11-01")).toBe("01/11/2026");
    expect(formatOriginDate("weird")).toBe("weird");
    expect(telHref("0258 3812 345")).toBe("tel:02583812345");
    expect(telHref("abc")).toBeNull();
    expect(safeWebHref("javascript:alert(1)")).toBeNull();
    expect(safeWebHref("https://htx.example.vn")).toBe("https://htx.example.vn/");
    expect(mapHref(21.05, 107.45)).toBe("https://www.google.com/maps?q=21.050000,107.450000");
  });
});
