import Link from "next/link";
import { JourneyIcon, type JourneyIconName } from "@/features/public-site/journey-icons";
import site from "@/features/public-site/public-site.module.css";
import type { LandingData } from "@/server/public/landing-page-fetch";
import { defaultImages, speciesFacts } from "./landing-content";
import type { TraceExample } from "./landing-example";
import s from "./landing-products.module.css";

const FACT_ICONS: Record<string, JourneyIconName> = { "Thả giống": "seeding", "Thu hoạch": "harvest", "Số ngày nuôi": "care" };

/** Một ví dụ về trang truy xuất: ảnh sản phẩm bên trái; bên phải là lô, nơi nuôi và các mốc thả giống, thu hoạch. */
function TraceExampleCard({ example }: { example: TraceExample }) {
  const { seed } = example;
  const chips = [example.lot ? `Lô ${example.lot}` : "", seed ? `Bè ${seed.raft}` : "", seed?.zone ?? ""].filter(Boolean);
  const meta = [seed?.itemName ? (/^giống/iu.test(seed.itemName) ? seed.itemName : `Giống ${seed.itemName}`) : "", seed?.supplier ? `Nhà cung cấp ${seed.supplier}` : ""].filter(Boolean);
  const species = speciesFacts(example.product);
  return (
    <div className={s.example}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh sản phẩm của lô, qua proxy ảnh công khai */}
      <img className={s.exampleImage} src={example.photo} alt={example.product} loading="lazy" />
      <div className={s.exampleBody}>
        <div className={s.exampleHead}>
          <h3>{example.product}</h3>
          {chips.map((chip) => <span key={chip} className={s.chip}>{chip}</span>)}
        </div>
        {meta.length ? <p className={s.exampleMeta}>{meta.join(" · ")}</p> : null}
        <ul className={s.facts}>
          {example.facts.map(([label, value]) => (
            <li key={label}>
              <span className={s.factIcon}><JourneyIcon name={FACT_ICONS[label] ?? "care"} /></span>
              <div><strong>{label}</strong><span>{value}</span></div>
            </li>
          ))}
          {species.map(([label, value]) => (
            <li key={label}>
              <span className={s.factIcon}><JourneyIcon name="nursery" /></span>
              <div><strong>{label}</strong><span>{value}</span></div>
            </li>
          ))}
        </ul>
        <Link className={site.button} href={example.href}>Xem trang truy xuất đầy đủ</Link>
      </div>
    </div>
  );
}

/** Sản phẩm đã có mã truy xuất, xếp lưới ảnh nhỏ gọn, kèm một ví dụ kết quả khi quét mã; không có giá. */
export function LandingProductsSection({ products, example }: { products: LandingData["products"]; example: TraceExample }) {
  return (
    <section id="san-pham" className={`${s.section} ${s.white}`} aria-labelledby="products-title">
      <div className={site.wrap}>
        <p className={s.eyebrow}>Đã có mã truy xuất nguồn gốc</p>
        <h2 id="products-title" className={`${site.heading} ${site.headingCentered} ${s.title}`}>Sản phẩm của hợp tác xã</h2>
        {products.length ? (
          <ul className={s.grid}>
            {products.map((product) => (
              <li key={product.name} className={s.card}>
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh sản phẩm do chủ HTX đăng, qua proxy ảnh công khai */}
                <img src={product.photoUrls[0] ?? defaultImages.product} alt="" loading="lazy" />
                <span className={s.badge}>Đã xác thực</span>
                <strong>{product.name}</strong>
              </li>
            ))}
          </ul>
        ) : null}
        <p className={`${s.eyebrow} ${s.exampleEyebrow}`}>Ví dụ kết quả truy xuất</p>
        <h3 className={`${site.heading} ${site.headingCentered} ${s.title}`}>Khi bạn quét một lô {example.product}</h3>
        <TraceExampleCard example={example} />
      </div>
    </section>
  );
}
