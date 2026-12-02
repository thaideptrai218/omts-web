import site from "@/features/public-site/public-site.module.css";
import type { LandingData } from "@/server/public/landing-page-fetch";
import type { LandingImage } from "./landing-content";
import { LandingCertificateStack } from "./landing-certificate-stack";
import { LandingGalleryCarousel } from "./landing-gallery-carousel";
import text from "./landing-sections.module.css";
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

/** Giấy chứng nhận còn hiệu lực có ảnh: chồng ảnh giấy bên trái; tiêu đề và lời cam kết bên phải, cùng kiểu chữ với phần hành trình. */
export function LandingCertificationsSection({ certifications }: { certifications: LandingData["cooperative"]["certifications"] }) {
  const shown = certifications.filter((cert): cert is Certification & { fileUrl: string } => !!cert.fileUrl && cert.state !== "Expired");
  if (shown.length === 0) return null;
  return (
    <section id="chung-nhan" className={`${s.section} ${s.white}`} aria-labelledby="cert-title">
      <div className={site.wrap}>
        <div className={s.certGrid} data-reveal-group>
          <div className={text.journeyText}>
            <h2 id="cert-title" className={site.heading}>Giấy chứng nhận</h2>
            <p className={text.journeyLead}>
              Với kinh nghiệm hơn <strong>20 năm</strong> trong việc nuôi trồng thủy hải sản, đặc biệt là <strong>Hàu</strong>,
            </p>
            <p>HTX Thủy sản Trung Nam cam kết mang đến cho khách hàng những sản phẩm</p>
            <ul className={s.promises}>
              <li>sạch nhất</li>
              <li>tươi nhất</li>
              <li>an toàn nhất</li>
            </ul>
          </div>
          <LandingCertificateStack certificates={shown} />
        </div>
      </div>
    </section>
  );
}
