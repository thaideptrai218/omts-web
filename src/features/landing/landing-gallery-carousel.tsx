"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LandingImage } from "./landing-content";
import s from "./landing-gallery.module.css";

/** Dải ảnh cuộn ngang: bấm mũi tên trái/phải để chuyển ảnh, vuốt hoặc dùng phím mũi tên khi đang chọn dải ảnh. */
export function LandingGalleryCarousel({ images }: { images: readonly LandingImage[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, images.length]);

  const move = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const slide = el.querySelector("li")?.getBoundingClientRect().width ?? el.clientWidth;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * (slide + 16), behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <div className={s.carousel} role="region" aria-roledescription="dải ảnh" aria-label="Hình ảnh hợp tác xã">
      <ul
        ref={track}
        className={s.track}
        onScroll={measure}
        tabIndex={0}
        aria-label="Danh sách ảnh, dùng phím mũi tên trái phải để chuyển"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
          if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
        }}
      >
        {images.map((image, index) => (
          <li key={image.url} className={s.slide} aria-label={`Ảnh ${index + 1} trên ${images.length}`}>
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh do chủ HTX đăng, qua proxy ảnh công khai */}
              <img src={image.url} alt={image.caption} loading="lazy" draggable={false} />
              {image.caption ? <figcaption>{image.caption}</figcaption> : null}
            </figure>
          </li>
        ))}
      </ul>
      <button type="button" className={`${s.arrow} ${s.prev}`} onClick={() => move(-1)} disabled={edge.start} aria-label="Ảnh trước">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
      </button>
      <button type="button" className={`${s.arrow} ${s.next}`} onClick={() => move(1)} disabled={edge.end} aria-label="Ảnh sau">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </button>
    </div>
  );
}
