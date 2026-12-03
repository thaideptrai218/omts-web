"use client";
import { useRef, type ImgHTMLAttributes } from "react";

/**
 * Ảnh có địa chỉ do kho lưu trữ ký, chỉ sống vài phút. Màn hình để mở lâu hoặc quay lại sau một lúc thì địa chỉ đã hết hạn
 * và ảnh vỡ; khi ảnh lỗi, gọi `onExpired` (tải lại bản ghi để lấy địa chỉ mới) tối đa một lần cho mỗi ảnh đang hiển thị, tránh vòng lặp khi ảnh hỏng thật. `onExpired` nên là làm mới im lặng (giữ nguyên màn hình).
 */
export function SignedImage({ onExpired, onError, alt, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { alt: string; onExpired?: () => void }) {
  const retried = useRef(false);
  // eslint-disable-next-line @next/next/no-img-element -- address signed by the storage and valid for a short time, not for the image optimiser of Next
  return <img {...rest} alt={alt} referrerPolicy="no-referrer" onError={(event) => {
    onError?.(event);
    if (!onExpired || retried.current) return;
    retried.current = true;
    onExpired();
  }} />;
}
