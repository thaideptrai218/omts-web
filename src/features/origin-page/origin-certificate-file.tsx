"use client";
import { useState } from "react";
import { ImageLightbox } from "@/features/public-site/zoomable-image";
import type { ProvenanceCooperative } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import s from "./origin-base.module.css";

type Certification = ProvenanceCooperative["certifications"][number];

/** "Xem chứng nhận": một ảnh mở phóng to ngay trong trang, một PDF mở ở tab mới. Không có tệp thì không hiện gì. */
export function CertificateFile({ cert, copy }: { cert: Certification; copy: OriginCopy }) {
  const [open, setOpen] = useState(false);
  if (!cert.fileUrl || !cert.fileKind) return null;
  if (cert.fileKind === "pdf") {
    return <a className={s.certLink} href={cert.fileUrl} target="_blank" rel="noopener noreferrer">{copy.viewCertificate} (PDF)</a>;
  }
  return <>
    <button type="button" className={s.certLink} onClick={() => setOpen(true)}>{copy.viewCertificate}</button>
    {open ? <ImageLightbox src={cert.fileUrl} alt={`${copy.certifications} ${cert.name}`} onClose={() => setOpen(false)} /> : null}
  </>;
}
