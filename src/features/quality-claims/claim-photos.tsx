"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { claimPhotoSrc } from "./claim-labels";
import s from "./claims-dialog.module.css";

type Props = { claimId: string; claimCode: string; count: number; /** At most this many thumbnails (the row of the table); every photo when left out. */ limit?: number };

/** The photos of a claim as thumbnails; one click opens it in a larger view with the next and previous photo. The photos are private and come through the BFF. */
export function ClaimPhotos({ claimId, claimCode, count, limit }: Props) {
  const [open, setOpen] = useState<number>();
  if (count < 1) return <span className={s.muted}>Không có ảnh</span>;
  const shown = Math.min(count, limit ?? count), src = (index: number) => claimPhotoSrc("quality-claims", claimId, index);
  return <>
    <ul className={s.thumbs} aria-label={`Ảnh của khiếu nại ${claimCode}`} onClick={(event) => event.stopPropagation()}>
      {Array.from({ length: shown }, (_, index) => <li key={index}>
        <button type="button" className={s.thumb} aria-label={`Xem ảnh ${index + 1} trong ${count} ảnh của ${claimCode}`} onClick={() => setOpen(index)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo read through the BFF with the session cookie, not through the image optimiser */}
          <img src={src(index)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        </button></li>)}
      {count > shown && <li className={s.muted}>+{count - shown}</li>}
    </ul>
    {open !== undefined && <Dialog open size="lg" mobileLayout="compact" title={`Ảnh ${open + 1}/${count} · ${claimCode}`} onOpenChange={(next) => { if (!next) setOpen(undefined); }}>
      <div className={s.lightbox}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private photo read through the BFF */}
        <img src={src(open)} alt={`Ảnh ${open + 1} của khiếu nại ${claimCode}`} referrerPolicy="no-referrer" />
      </div>
      <div className="mt-3 flex justify-between gap-2">
        <Button className="w-auto" variant="secondary" disabled={open === 0} onClick={() => setOpen(open - 1)}>Ảnh trước</Button>
        <Button className="w-auto" variant="secondary" disabled={open >= count - 1} onClick={() => setOpen(open + 1)}>Ảnh sau</Button>
      </div>
    </Dialog>}
  </>;
}
