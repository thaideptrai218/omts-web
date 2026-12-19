import { ProductIntro } from "@/features/public-site/product-intro";
import type { ProvenancePage } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { decimal } from "./origin-farm-format";
import base from "./origin-base.module.css";
import farm from "./origin-farm.module.css";

/** "Về sản phẩm": lời giới thiệu từ danh mục. Chỉ hiện khi có thêm điều để nói ngoài tên, ảnh và cỡ đã có ở đầu trang. */
export function OriginProductSection({ page, copy }: { page: ProvenancePage; copy: OriginCopy }) {
  const all = page.productDetails ?? [];
  const products = all.length > 1 ? all : all.filter((product) => product.description);
  if (products.length === 0) return null;
  // Đầu trang chỉ ghi cỡ khi đúng một sản phẩm có cỡ; còn lại thì ghi ở từng sản phẩm.
  const sized = all.filter((product) => product.sizeMinCm && product.sizeMaxCm);
  return (
    <section aria-labelledby="origin-products">
      <h2 id="origin-products" className={base.lotsHeading}>{copy.aboutProduct}</h2>
      <div className={farm.stack}>
        {products.map((product) => (
          <ProductIntro key={product.name}
            // Ảnh đầu tiên của sản phẩm duy nhất đã là ảnh đầu trang.
            product={all.length === 1 ? { ...product, photoUrls: product.photoUrls.slice(1) } : product}
            facts={sized.length > 1 && sized.includes(product) ? [[copy.size, `${decimal(product.sizeMinCm!)} – ${decimal(product.sizeMaxCm!)} cm`]] : []} />
        ))}
      </div>
    </section>
  );
}
