"use client";

import { useEffect, useState } from "react";

type NavItem = { href: string; label: string };

/** Dải quan sát nằm ở khoảng 30-40% chiều cao màn hình: mục nào đang phủ dải này là mục người xem đang đọc. */
const BAND_MARGIN = "-30% 0px -60% 0px";

/**
 * Liên kết đầu trang giới thiệu; liên kết "#mục" nổi lên theo mục đang cuộn tới (IntersectionObserver).
 * Mục không nằm trong menu hoặc phần đầu/cuối trang thì không liên kết nào được đánh dấu.
 */
export function LandingScrollSpyNav({ items }: { items: readonly NavItem[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const sections = items
      .filter((item) => item.href.startsWith("#"))
      .map((item) => document.getElementById(item.href.slice(1)))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;

    // Mọi mục trên trang (kể cả mục không có trong menu) đều được quan sát để biết khi nào rời khỏi mục gần nhất.
    const all = Array.from(document.querySelectorAll<HTMLElement>("main section[id]"));
    const inBand = new Set<string>();
    const listed = new Set(sections.map((el) => el.id));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) inBand.add(entry.target.id);
        else inBand.delete(entry.target.id);
      }
      // Nhiều mục cùng chạm dải thì lấy mục nằm trước trong trang.
      const current = all.find((el) => inBand.has(el.id));
      setActiveId(current && listed.has(current.id) ? current.id : null);
    }, { rootMargin: BAND_MARGIN, threshold: 0 });
    all.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  return (
    <>
      {items.map((item) => (
        <a key={item.href} href={item.href} aria-current={item.href === `#${activeId}` ? "location" : undefined}>{item.label}</a>
      ))}
    </>
  );
}
