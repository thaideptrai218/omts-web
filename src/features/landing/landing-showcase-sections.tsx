import site from "@/features/public-site/public-site.module.css";
import type { LandingData } from "@/server/public/landing-page-fetch";
import type { LandingImage } from "./landing-content";
import { LandingGalleryCarousel } from "./landing-gallery-carousel";
import s from "./landing-showcase.module.css";

/** Hình ảnh hợp tác xã dạng dải ảnh chuyển trái phải; chú thích từng ảnh do chủ hợp tác xã nhập khi đăng ảnh. */
export function LandingGallerySection({ images }: { images: readonly LandingImage[] }) {
  if (images.length === 0) return null;
  return (
    <section id="hinh-anh" className={s.section} aria-labelledby="gallery-title">
      <div className={site.wrap}>
        <h2 id="gallery-title" className={`${site.heading} ${site.headingCentered}`}>Hình ảnh hợp tác xã</h2>
        <LandingGalleryCarousel images={images} />
      </div>
    </section>
  );
}

type Certification = LandingData["cooperative"]["certifications"][number];

/** Giấy chứng nhận an toàn thực phẩm: tiêu đề ở giữa; ảnh giấy nghiêng nhẹ bên trái, lời cam kết bên phải. Không liệt kê giấy tờ khác. */
export function LandingCertificationsSection({ certifications }: { certifications: LandingData["cooperative"]["certifications"] }) {
  const featured = certifications.find((cert): cert is Certification & { fileUrl: string } => !!cert.fileUrl && cert.state !== "Expired");
  if (!featured) return null;
  return (
    <section id="chung-nhan" className={`${s.section} ${s.white}`} aria-labelledby="cert-title">
      <div className={site.wrap}>
        <h2 id="cert-title" className={`${site.heading} ${site.headingCentered}`}>Chứng nhận vệ sinh an toàn thực phẩm</h2>
        <div className={s.certGrid}>
          <a href={featured.fileUrl} target="_blank" rel="noopener noreferrer" className={s.paper} aria-label={`${featured.name} (mở ảnh cỡ lớn, tab mới)`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh giấy chứng nhận qua proxy ảnh công khai */}
            <img src={featured.fileUrl} alt={`Ảnh ${featured.name}`} loading="lazy" />
          </a>
          <blockquote className={s.pledge}>
            <p className={s.pledgeLead}>
              Với kinh nghiệm hơn <strong>20 năm</strong> trong việc nuôi trồng thủy hải sản, đặc biệt là <strong>Hàu</strong>,
            </p>
            <p className={s.pledgeBody}>
              HTX Thủy sản Trung Nam cam kết mang đến cho khách hàng những sản phẩm
            </p>
            <ul className={s.promises}>
              <li>sạch nhất</li>
              <li>tươi nhất</li>
              <li>an toàn nhất</li>
            </ul>
          </blockquote>
        </div>
      </div>
    </section>
  );
}
