import { aboutDefaults, pressArticles } from "./landing-about-content";
import site from "@/features/public-site/public-site.module.css";
import s from "./landing-about.module.css";

/**
 * "Về hợp tác xã": câu chuyện bên trái; bên phải là ảnh chủ hợp tác xã và ảnh bìa các bài báo (bấm vào mở bài gốc).
 * Tiêu đề các bài báo liệt kê ngay bên dưới.
 */
export function LandingAboutSection({ cooperativeName }: { cooperativeName?: string }) {
  const name = (cooperativeName ?? "HTX Thủy sản Trung Nam").replace(/^HTX /u, "Hợp tác xã ");
  const { paragraphs, photo } = aboutDefaults;
  return (
    <section id="gioi-thieu" className={`${s.section} ${s.white}`} aria-labelledby="about-title">
      <div className={site.wrap}>
        <div className={s.grid} data-reveal-group>
          <div className={s.text}>
            <h2 id="about-title" className={site.heading}>Về {name}</h2>
            {paragraphs.map((text) => <p key={text}>{text}</p>)}
          </div>
          <div className={s.pictures}>
            <figure className={s.photo}>
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh trong thư mục public */}
              <img src={photo.url} alt={photo.caption || `Vùng nuôi của ${name}`} loading="lazy" />
              {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
            </figure>
            <ul className={s.thumbs}>
              {pressArticles.map((article) => (
                <li key={article.url}>
                  <a className={s.thumb} href={article.url} target="_blank" rel="noopener noreferrer" aria-label={`${article.outlet}: ${article.title} (mở tab mới)`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- ảnh bìa bài báo, tệp tĩnh trong thư mục public */}
                    <img src={article.image} alt="" loading="lazy" />
                    <span>{article.outlet}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {pressArticles.length ? (
          <div className={s.articles}>
            <h3>Báo chí nói về hợp tác xã</h3>
            <ul>
              {pressArticles.map((article) => (
                <li key={article.url}>
                  <a href={article.url} target="_blank" rel="noopener noreferrer">
                    <span className={s.outlet}>{article.outlet} · {article.date}</span>
                    <strong>{article.title}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
