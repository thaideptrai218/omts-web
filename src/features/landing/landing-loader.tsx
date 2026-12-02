"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import s from "./landing-loader.module.css";

/** Mạng quá chậm hoặc ảnh treo thì vẫn mở trang sau khoảng này, không giữ người xem mãi ở màn chờ. */
const MAX_WAIT_MS = 15_000;
const FADE_MS = 500;

/** Chờ một ảnh tải xong; ảnh lỗi cũng tính là xong để không chặn trang. */
function settled(image: HTMLImageElement) {
  // Ảnh lazy ngoài màn hình sẽ không tự tải khi trang còn bị che, nên chuyển sang tải ngay.
  image.loading = "eager";
  if (image.complete) return Promise.resolve();
  return new Promise<void>((resolve) => {
    image.addEventListener("load", () => resolve(), { once: true });
    image.addEventListener("error", () => resolve(), { once: true });
  });
}

/** Khối nội dung hiện dần khi cuộn tới: con trực tiếp của khung mỗi mục, riêng lưới có `data-reveal-group` thì hiện từng cột. */
function revealTargets() {
  return Array.from(document.querySelectorAll<HTMLElement>("main > section[id] > div > *"))
    .flatMap((el) => (el.hasAttribute("data-reveal-group") ? Array.from(el.children) as HTMLElement[] : [el]));
}

/**
 * Màn chờ của trang giới thiệu: che trang tới khi mọi ảnh tải xong, rồi mở trang và cho từng khối mờ dần hiện ra khi cuộn tới.
 * Nội dung chỉ bị ẩn khi JavaScript chạy; không có JavaScript thì CSS tự gỡ màn chờ.
 */
export function LandingLoader() {
  const [phase, setPhase] = useState<"loading" | "leaving" | "done">("loading");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const images = Array.from(document.querySelectorAll<HTMLImageElement>("img"));
    let active = true, loaded = 0;
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const open = () => {
      if (!active) return;
      active = false;
      document.documentElement.style.overflow = overflow;
      setPhase("leaving");
    };
    const cap = window.setTimeout(open, MAX_WAIT_MS);
    void Promise.all(images.map((image) => settled(image).then(() => {
      loaded += 1;
      if (active) setProgress(Math.round((loaded / images.length) * 100));
    }))).then(open);
    return () => {
      if (active) document.documentElement.style.overflow = overflow;
      active = false;
      window.clearTimeout(cap);
    };
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = revealTargets();
    targets.forEach((el) => el.classList.add(s.reveal));
    return () => targets.forEach((el) => el.classList.remove(s.reveal, s.shown));
  }, []);

  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = window.setTimeout(() => setPhase("done"), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Chỉ bắt đầu quan sát sau khi màn chờ mở, để khối đầu tiên cũng được thấy lúc hiện dần.
  const opened = phase !== "loading";
  useEffect(() => {
    if (!opened || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add(s.shown);
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll(`.${s.reveal}`).forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [opened]);

  if (phase === "done") return null;
  return (
    <div className={`${s.overlay} ${phase === "leaving" ? s.leaving : ""}`} role="status" aria-label="Đang tải trang">
      <noscript><style>{`.${s.overlay}{display:none}`}</style></noscript>
      <BrandMark compact />
      <div className={s.bar} aria-hidden="true"><span style={{ transform: `scaleX(${progress / 100})` }} /></div>
      <p>Đang tải hình ảnh… {progress}%</p>
    </div>
  );
}
