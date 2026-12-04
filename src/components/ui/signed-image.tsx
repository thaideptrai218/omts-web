"use client";
import { useRef, useState, type ImgHTMLAttributes } from "react";

/**
 * Ảnh có địa chỉ do kho lưu trữ ký, chỉ sống vài phút. Màn hình để mở lâu hoặc quay lại sau một lúc thì địa chỉ đã hết hạn
 * và ảnh vỡ; khi ảnh lỗi, gọi `onExpired` (tải lại bản ghi để lấy địa chỉ mới) tối đa một lần cho mỗi ảnh đang hiển thị, tránh vòng lặp khi ảnh hỏng thật. `onExpired` nên là làm mới im lặng (giữ nguyên màn hình).
 * Ảnh lỗi hoặc không có địa chỉ được thay bằng hình giữ chỗ vừa khung, không để chữ `alt` tràn ra ngoài; địa chỉ mới thì tải lại ảnh.
 */
export function SignedImage({ onExpired, onError, alt, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { alt: string; onExpired?: () => void }) {
  const retried = useRef(false);
  const [failed, setFailed] = useState<ImgHTMLAttributes<HTMLImageElement>["src"]>();
  if (!rest.src || failed === rest.src) {
    const label = alt ? `${alt} (không tải được)` : undefined;
    return <span className="grid size-full place-items-center" data-photo-missing role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} title={label}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="size-1/2 max-h-8 max-w-8 opacity-60" aria-hidden="true">
        <path d="M4 5h16v14H4V5Zm0 11 5-5 4 4 2-2 5 5M15 9h.01" />
      </svg>
    </span>;
  }
  // eslint-disable-next-line @next/next/no-img-element -- address signed by the storage and valid for a short time, not for the image optimiser of Next
  return <img {...rest} alt={alt} referrerPolicy="no-referrer" onError={(event) => {
    onError?.(event);
    setFailed(rest.src);
    if (!onExpired || retried.current) return;
    retried.current = true;
    onExpired();
  }} />;
}
