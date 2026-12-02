/**
 * Nội dung mặc định của mục "Về hợp tác xã", khẩu hiệu uy tín và các bài báo. Chủ hợp tác xã sẽ chỉnh được ở phần quản lý
 * trang giới thiệu khi chức năng đó có; đến lúc đó nội dung từ máy chủ thay cho các đoạn dưới đây.
 * Đoạn đầu và các bài báo có nguồn (xem plans/reports/researcher-261202-htx-trung-nam-facts.md); chưa có năm thành lập nên chưa
 * ghi số năm kinh nghiệm. Hai đoạn sau là phần câu chuyện chuyển đổi số do chủ hợp tác xã yêu cầu viết, không nêu chức năng hay số liệu.
 */
export const aboutDefaults = {
  paragraphs: [
    "Hợp tác xã Thủy sản Trung Nam nuôi hàu trên vùng biển Vân Đồn, Quảng Ninh, nơi con hàu Thái Bình Dương được nuôi đầu tiên ở Việt Nam. Theo báo Nông nghiệp và Môi trường (2024), hợp tác xã là một trong những đơn vị đầu tiên của tỉnh được cấp phép sử dụng mặt nước nuôi biển.",
    "Theo định hướng chuyển đổi số của Nhà nước, HTX Thủy sản Trung Nam là một trong những hợp tác xã đầu tiên hưởng ứng. Trước sự phát triển hiện đại của công nghệ số và yêu cầu ngày càng khắt khe về nguồn gốc xuất xứ của các loại thủy sản hiện nay, hợp tác xã đã chủ động đưa hoạt động nuôi trồng lên nền tảng số, từng bước hiện đại hóa cách làm nghề và minh bạch hóa chặng đường từ vùng nuôi đến tay người tiêu dùng.",
    "Đó cũng là cam kết của hợp tác xã với khách hàng: mỗi con hàu được bán ra đều có nguồn gốc rõ ràng, đáng tin cậy.",
  ],
  photo: { url: "/landing/mau/chu-htx.webp", caption: "Chủ hợp tác xã bên giàn nuôi hàu" },
};

export type PressArticle = { outlet: string; title: string; date: string; url: string; image: string };

/**
 * Các bài báo đã mở và đọc, xem báo cáo nghiên cứu để biết nguồn. Ảnh là ảnh bìa của chính bài báo, lưu ở public/landing/bao
 * (trang chặn tải ảnh từ máy chủ ngoài), chỉ làm hình xem trước kèm liên kết về bài gốc; bản quyền thuộc tòa soạn.
 */
export const pressArticles: readonly PressArticle[] = [
  { outlet: "Đại Đoàn Kết", date: "07/02/2025", title: "Phó Thủ tướng Trần Hồng Hà thăm, động viên người nuôi trồng thủy sản huyện Vân Đồn", url: "https://daidoanket.vn/pho-thu-tuong-tran-hong-ha-tham-dong-vien-nguoi-nuoi-trong-thuy-san-huyen-van-don-10299500.html", image: "/landing/bao/bao-dai-doan-ket.webp" },
  { outlet: "Nông nghiệp và Môi trường", date: "02/01/2025", title: "Vân Đồn: ngày biển hồi sinh", url: "https://nongnghiepmoitruong.vn/van-don--ngay-bien-hoi-sinh-d414270.html", image: "/landing/bao/bao-van-don-ngay-bien-hoi-sinh.webp" },
  { outlet: "Nông nghiệp và Môi trường", date: "26/03/2024", title: "\"Revolution\" in the middle of Van Don sea", url: "https://van.nongnghiepmoitruong.vn/revolution-in-the-middle-of-van-don-sea-d380068.html", image: "/landing/bao/bao-revolution-van-don-sea.webp" },
];
