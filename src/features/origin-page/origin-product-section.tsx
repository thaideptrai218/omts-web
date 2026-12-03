import { ProductIntro } from "@/features/public-site/product-intro";
import type { ProvenancePage } from "@/server/public/origin-page-schema";
import { decimal, raftSize } from "./origin-farm-format";
import s from "./origin-farm.module.css";

/** Mục "Sản phẩm": giới thiệu sản phẩm, đặc điểm nổi bật và quy mô sản xuất. Mọi câu đều ghép từ dữ liệu của hóa đơn, không viết lời quảng cáo thêm. */
export function OriginProductSection({ page }: { page: ProvenancePage }) {
  const origins = page.lots.flatMap((lot) => (lot.originState === "Published" && lot.origin ? [lot.origin] : []));
  const products = page.productDetails ?? [];

  const highlights: (readonly [string, string])[] = [];
  const size = products.find((p) => p.sizeMinCm && p.sizeMaxCm);
  if (size) highlights.push(["Cỡ hàu", `${decimal(size.sizeMinCm!)} – ${decimal(size.sizeMaxCm!)} cm`]);
  const days = origins.flatMap((o) => (o.daysOfFarming == null ? [] : [o.daysOfFarming]));
  if (days.length) highlights.push(["Thời gian nuôi trên bè", `${Math.max(...days)} ngày`]);
  const seeds = [...new Set(origins.flatMap((o) => o.seedings.map((x) => x.seedItemName)))];
  if (seeds.length) highlights.push(["Con giống", seeds.join(", ")]);
  const care = origins.reduce((sum, o) => sum + (o.farm?.care.length ?? 0), 0);
  const water = origins.reduce((sum, o) => sum + (o.farm?.water.length ?? 0), 0);
  if (care || water) highlights.push(["Theo dõi trong vụ", [care ? `${care} lần chăm sóc` : "", water ? `${water} lần đo nước` : ""].filter(Boolean).join(", ")]);
  if (origins.length) highlights.push(["Truy xuất", "Tới vùng nuôi, bè và ngày thu hoạch"]);

  // Mỗi bè chỉ kể quy mô một lần, kể cả khi hóa đơn có nhiều lô của bè đó.
  const scales = origins.flatMap((o, index) => (o.farm && origins.findIndex((x) => x.zoneName === o.zoneName && x.raftCode === o.raftCode) === index ? [{ o, farm: o.farm }] : []));

  return (
    <div className={s.stack}>
      {products.map((product) => <ProductIntro key={product.name} product={product} />)}
      {highlights.length ? (
        <section className={s.panel} aria-labelledby="origin-highlights">
          <h2 id="origin-highlights" className={s.heading}>Đặc điểm nổi bật của sản phẩm</h2>
          <dl className={s.highlights}>{highlights.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
        </section>
      ) : null}
      {scales.length ? (
        <section className={s.panel} aria-labelledby="origin-scale">
          <h2 id="origin-scale" className={s.heading}>Quy mô sản xuất</h2>
          {scales.map(({ o, farm }) => (
            <div key={`${o.zoneName}-${o.raftCode}`} className={s.scale}>
              <p className={s.scaleName}>{o.zoneName} · Bè {o.raftCode}</p>
              <ul className={s.tiles}>
                {farm.zoneArea ? <li><strong>{decimal(farm.zoneArea)} ha</strong><span>Diện tích vùng nuôi</span></li> : null}
                {raftSize(farm.raftLengthM, farm.raftWidthM) ? <li><strong>{raftSize(farm.raftLengthM, farm.raftWidthM)}</strong><span>Kích thước bè</span></li> : null}
                <li><strong>{farm.raftLaneCount}</strong><span>Làn nuôi trên bè</span></li>
                <li><strong>{farm.lotLaneCount}</strong><span>Làn thu trong lô này</span></li>
              </ul>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
