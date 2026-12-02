import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { PublicFrame } from "@/features/public-site/public-frame";
import { SeaScene } from "@/features/public-site/sea-scene";
import site from "@/features/public-site/public-site.module.css";
import type { LandingData } from "@/server/public/landing-page-fetch";
import { LandingAboutSection } from "./landing-about-section";
import { defaultImages, navLinks, type LandingImage } from "./landing-content";
import { LandingJourneySection } from "./landing-content-sections";
import type { TraceExample } from "./landing-example";
import { LandingFooter } from "./landing-footer";
import { LandingHero } from "./landing-hero";
import { LandingLoader } from "./landing-loader";
import { LandingScrollSpyNav } from "./landing-scroll-spy-nav";
import { LandingProductsSection } from "./landing-products-section";
import { LandingCertificationsSection, LandingGallerySection } from "./landing-showcase-sections";
import sections from "./landing-sections.module.css";
import { ZaloBubble } from "./zalo-bubble";

type Props = { data: LandingData | null; example: TraceExample; signedIn?: boolean };

function imagesOf(data: LandingData | null, section: "Background" | "Press" | "Gallery", fallback: LandingImage[]): LandingImage[] {
  const own = data?.photos.filter((photo) => photo.section === section).map((photo) => ({ url: photo.url, caption: photo.caption ?? "" })) ?? [];
  return own.length ? own : fallback;
}

/**
 * Trang giới thiệu công khai tại "/". Thứ tự: đầu trang, về hợp tác xã và báo chí, chứng nhận, hình ảnh, hành trình một lô,
 * sản phẩm, chân trang. Ảnh do chủ hợp tác xã đăng; chưa đăng thì dùng ảnh mặc định.
 */
export function LandingPage({ data, example, signedIn = false }: Props) {
  const entry = signedIn ? { href: "/dashboard", label: "Vào hệ thống" } : { href: "/login", label: "Đăng nhập" };
  const links = navLinks.map((l) => <a key={l.href} href={l.href}>{l.label}</a>);
  const background = imagesOf(data, "Background", [{ url: defaultImages.background, caption: "" }])[0];
  return (
    <PublicFrame
      skipLabel="Bỏ qua, đến nội dung chính"
      headerLabel="Đầu trang giới thiệu"
      brand={<Link href="/" className={site.brand} aria-label="Về đầu trang"><BrandMark compact /></Link>}
      nav={<LandingScrollSpyNav items={navLinks} />}
      action={<Link className={site.button} href={entry.href}>{entry.label}</Link>}
      footer={<LandingFooter links={links} entry={entry} />}
    >
      <LandingLoader />
      <LandingHero background={background.url} credit={background.caption} example={example} />
      <LandingAboutSection cooperativeName={data?.cooperative.fullName} />
      <LandingCertificationsSection certifications={data?.cooperative.certifications ?? []} />
      <LandingGallerySection images={imagesOf(data, "Gallery", defaultImages.gallery)} />
      <LandingJourneySection example={example} />
      <LandingProductsSection products={data?.products ?? []} example={example} />
      <div className={sections.sea} aria-hidden="true"><SeaScene className={sections.scene} /></div>
      <ZaloBubble />
    </PublicFrame>
  );
}
