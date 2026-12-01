/** Biểu tượng Zalo (khối vuông bo tròn màu xanh, chữ Zalo trắng), vẽ bằng SVG để không phụ thuộc tệp ảnh. */
export function ZaloLogo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} role="img" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="11" fill="#0068ff" />
      <path d="M24 9C15.7 9 9 14.9 9 22.3c0 4 2 7.6 5.2 10-.3 1.7-1.2 3.4-2.6 4.8 3.1-.2 5.6-1.3 7.2-2.8 1.7.5 3.4.7 5.2.7 8.3 0 15-5.9 15-13.3S32.3 9 24 9Z" fill="#fff" />
      <text x="24" y="26" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="11.5" fill="#0068ff">Zalo</text>
    </svg>
  );
}
