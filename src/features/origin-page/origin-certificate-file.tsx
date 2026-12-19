"use client";
import { useState } from "react";
import { ImageLightbox } from "@/features/public-site/zoomable-image";
import type { ProvenanceCooperative } from "@/server/public/origin-page-schema";
import s from "./origin-base.module.css";

type Certification = ProvenanceCooperative["certifications"][number];

/** "Xem chứng nhận": một ảnh mở phóng to ngay trong trang, một PDF mở ở tab mới. Không có tệp thì không hiện gì.
 * Chỉ nhận chữ, không nhận cả `copy`: `copy` có hàm, mà hàm truyền từ server sang client component làm hỏng cả trang. */
export function CertificateFile({ cert, label, imageAlt }: { cert: Certification; label: string; imageAlt: string }) {
  const [open, setOpen] = useState(false);
  if (!cert.fileUrl || !cert.fileKind) return null;
  if (cert.fileKind === "pdf") {
    return <a className={s.certLink} href={cert.fileUrl} target="_blank" rel="noopener noreferrer">{label} (PDF)</a>;
  }
  return <>
    <button type="button" className={s.certLink} onClick={() => setOpen(true)}>{label}</button>
    {open ? <ImageLightbox src={cert.fileUrl} alt={imageAlt} onClose={() => setOpen(false)} /> : null}
  </>;
}
