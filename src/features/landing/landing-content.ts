/** Nội dung tĩnh của trang giới thiệu (tiếng Việt) và ảnh mặc định khi chủ hợp tác xã chưa đăng ảnh của mình. */
import { samplePhotos } from "@/features/origin-page/origin-sample";
import type { JourneyStep } from "@/features/public-site/journey-line";

export const navLinks = [
  { href: "/tra-cuu", label: "Tra cứu" },
  { href: "#gioi-thieu", label: "Giới thiệu" },
  { href: "#chung-nhan", label: "Chứng nhận" },
  { href: "#hinh-anh", label: "Hình ảnh" },
  { href: "#hanh-trinh", label: "Hành trình" },
  { href: "#san-pham", label: "Sản phẩm" },
] as const;

export type LandingImage = { url: string; caption: string };

/**
 * Ảnh mặc định, đều từ Wikimedia Commons (nguồn ở /landing/nguon-anh.txt); chủ hợp tác xã đăng ảnh ở Cài đặt,
 * Trang giới thiệu thì thay thế. Không in nguồn trên ảnh; tác giả và giấy phép nằm ở liên kết "Nguồn ảnh"
 * cuối trang (giấy phép CC BY bắt buộc, đừng bỏ liên kết). Ảnh báo chí mặc định là ảnh chụp bản tin VTV1.
 */
export const defaultImages = {
  background: "/landing/mau/nen-lang-be.webp",
  press: [{ url: "/landing/mau/ban-tin-vtv1.webp", caption: "Bản tin Thời sự VTV1 tại Quảng Ninh. Nguồn: VTV1" }] as LandingImage[],
  gallery: [
    { url: samplePhotos.floats, caption: "Khu nuôi hàu bè" },
    { url: samplePhotos.harvest, caption: "Hàu sau thu hoạch" },
    { url: samplePhotos.ropes, caption: "Giàn bè trên vịnh" },
    { url: "/landing/mau/vinh-bai-tu-long.webp", caption: "Vịnh Bái Tử Long" },
  ] as LandingImage[],
  product: samplePhotos.harvest,
};

/** Ảnh từng chặng là ảnh minh họa tĩnh trong public/landing/mau (nguồn ở /landing/nguon-anh.txt). */
export const journey: readonly JourneyStep[] = [
  { key: "uom", icon: "nursery", badge: "Ngày 1", title: "Ươm giống", detail: "Ghi lô giống, nguồn gốc và người phụ trách.", photo: { url: "/landing/mau/hanh-trinh-uom.webp", alt: "Giống hàu được ươm trước khi thả" } },
  { key: "tha", icon: "seeding", badge: "Ngày 31", title: "Thả giống", detail: "Ghi ngày thả, loại giống, bè và làn nuôi.", photo: { url: "/landing/mau/khu-nuoi-hau.webp", alt: "Thả giống hàu xuống bè nuôi" } },
  { key: "cham", icon: "care", badge: "Ngày 32 đến 244", title: "Chăm sóc", detail: "Ghi nhật ký, ảnh, vật tư và chất lượng nước.", photo: { url: "/landing/mau/gian-be.webp", alt: "Kiểm tra dây hàu trong lúc nuôi" } },
  { key: "thu", icon: "harvest", badge: "Ngày 245", title: "Thu hoạch", detail: "Cân tại bè, mỗi lô có một mã riêng.", photo: { url: "/landing/mau/ro-hau.webp", alt: "Thu hoạch hàu tại bè" } },
  { key: "ban", icon: "sale", badge: "Ngày 246", title: "Bán hàng", detail: "Hóa đơn có mã QR dẫn về đúng lô đã bán.", photo: { url: "/landing/mau/ro-hau.webp", alt: "Hàu đóng gói để bán" } },
];

/** Lô minh họa trên thẻ đầu trang, dùng khi chưa chọn hóa đơn mẫu. */
export const sampleTrace = {
  product: "Hàu Thái Bình Dương",
  description: "Hàu sữa nuôi tại Vân Đồn, Quảng Ninh.",
  photo: "/landing/mau/ro-hau.webp",
  lot: "B03-20261026",
  facts: [["Thả giống", "26/03/2026"], ["Thu hoạch", "26/10/2026"], ["Số ngày nuôi", "214 ngày"]],
} as const;

/**
 * Thông tin chung của loài hàu bán ra, để người xem trang giới thiệu hiểu sản phẩm; không phải số liệu của lô đang nuôi.
 * Chỉ ghi điều có nguồn nói đúng về Vân Đồn:
 * - Báo Nông nghiệp và Môi trường, "Nuôi đặc sản vùng Đông Bắc, bài 2" (03/07/2019): Bản Sen, Vân Đồn là nơi khởi nguồn cho con hàu
 *   Thái Bình Dương có mặt ở nước ta; nuôi bằng dây thừng gắn phao nổi; "sau 8 tháng thả nuôi" thu hoạch.
 * - Báo Nông nghiệp và Môi trường (2025): vụ hàu đầu tiên sau bão Yagi của hộ nuôi Vân Đồn thu hoạch "sau gần một năm".
 * Số 8–12 tháng gộp hai mốc đó; nó thay đổi theo mùa thả giống và cỡ giống. Hàu bản địa chưa có nguồn xác minh nên không có dòng nào.
 */
export function speciesFacts(productName: string): (readonly [string, string])[] {
  if (!/thái bình dương/iu.test(productName)) return [];
  return [
    ["Khởi nguồn", "Vân Đồn là nơi đầu tiên nuôi hàu Thái Bình Dương ở Việt Nam"],
    ["Cách nuôi", "Dây treo gắn phao nổi trên mặt biển"],
    ["Thời gian nuôi", "Khoảng 8 đến 12 tháng kể từ khi thả giống"],
  ];
}
