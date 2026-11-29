"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { StatusPill } from "@/components/ui/management-page";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice } from "@/features/operations/ui";
import type { CooperativeView } from "./contracts";
import { acceptedImageTypes, ImageCropDialog, imageFileProblem, type CropKind } from "./image-crop-dialog";

function CameraIcon({ className = "size-4" }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4V8Z" /><circle cx="12" cy="13" r="3.5" />
  </svg>;
}

/** A button with a small menu under it; closes on Escape or a click elsewhere. */
function ImageMenu({ label, align, round, children }: Readonly<{ label: string; align: "left" | "right"; round?: boolean; children: (close: () => void) => ReactNode }>) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <div ref={root} className="relative">
    <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}
      className={round ? "grid size-9 place-items-center rounded-full border border-border bg-surface text-text shadow-sm hover:bg-surface-subtle" : "inline-flex items-center gap-2 rounded-control border border-border bg-surface/95 px-3 py-1.5 text-[13px] font-medium text-text shadow-sm hover:bg-surface"}>
      <CameraIcon />{!round && <span>{label}</span>}
    </button>
    {open && <div role="menu" aria-label={label} className={`absolute z-20 w-48 rounded-control border border-border bg-surface p-1 shadow-lg ${align === "right" ? "right-0" : "left-0"} bottom-full mb-1`}>{children(() => setOpen(false))}</div>}
  </div>;
}
const menuItem = "block w-full rounded-control px-3 py-2 text-left text-[13px] hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Facebook-style top of the profile: cover picture, round logo over its corner, name and status. A picked picture goes
 * through the crop dialog first; only the cropped result is uploaded.
 */
export function CooperativeImageHeader({ record, name, pending, blocked, error, onUpload, onRemove }: Readonly<{
  record: CooperativeView; name: string; pending: boolean; blocked: boolean; error?: string;
  onUpload(kind: CropKind, file: File): Promise<boolean>; onRemove(kind: CropKind): Promise<boolean>;
}>) {
  const [crop, setCrop] = useState<{ kind: CropKind; file: File }>(), [problem, setProblem] = useState<string>();
  const coverInput = useRef<HTMLInputElement>(null), logoInput = useRef<HTMLInputElement>(null), confirmation = useActionDialog();
  const disabled = pending || blocked;
  function picked(kind: CropKind, input: HTMLInputElement | null) {
    const file = input?.files?.[0];
    if (input) input.value = "";
    if (!file) return;
    const message = imageFileProblem(file);
    setProblem(message);
    if (!message) setCrop({ kind, file });
  }
  async function remove(kind: CropKind) {
    const target = kind === "cover" ? "ảnh bìa" : "logo";
    if (await confirmation.confirm(`Xóa ${target} hiện tại? Ảnh ở đường dẫn cũ sẽ không còn xem được; thông tin đang nhập được giữ nguyên.`)) await onRemove(kind);
  }
  const short = [record.shortName, record.yearEstablished ? `Thành lập ${record.yearEstablished}` : ""].filter(Boolean).join(" · ");
  return <section aria-label="Ảnh bìa và logo hợp tác xã" className="overflow-hidden rounded-card border border-border bg-surface">
    {confirmation.dialog}
    <div className="relative w-full bg-gradient-to-br from-primary/30 via-primary/10 to-surface-subtle" style={{ aspectRatio: "820 / 312" }}>
      {record.coverPhotoUrl && <Image unoptimized fill sizes="820px" src={record.coverPhotoUrl} alt="Ảnh bìa hợp tác xã" className="object-cover" />}
      {!record.coverPhotoUrl && <p className="absolute inset-0 grid place-items-center text-sm text-text-muted">Chưa có ảnh bìa</p>}
      <div className="absolute bottom-3 right-3">
        <ImageMenu label="Đổi ảnh bìa" align="right">{(close) => <>
          <button type="button" role="menuitem" className={menuItem} disabled={disabled} onClick={() => { close(); coverInput.current?.click(); }}>Tải ảnh lên</button>
          {record.coverPhotoUrl && <button type="button" role="menuitem" className={`${menuItem} text-danger`} disabled={disabled} onClick={() => { close(); void remove("cover"); }}>Xóa ảnh bìa</button>}
        </>}</ImageMenu>
      </div>
    </div>
    <div className="flex flex-wrap items-end gap-x-5 gap-y-2 px-4 pb-4 sm:px-6">
      <div className="relative -mt-12 size-24 shrink-0 sm:-mt-16 sm:size-32">
        <div className="size-full overflow-hidden rounded-full border-4 border-surface bg-surface-subtle ring-1 ring-border">
          {record.logoUrl
            ? <Image unoptimized width={256} height={256} src={record.logoUrl} alt="Logo hợp tác xã" className="size-full object-cover" />
            : <p className="grid size-full place-items-center px-2 text-center text-xs text-text-muted">Chưa có logo</p>}
        </div>
        <div className="absolute bottom-0 right-0">
          <ImageMenu label="Đổi logo" align="left" round>{(close) => <>
            <button type="button" role="menuitem" className={menuItem} disabled={disabled} onClick={() => { close(); logoInput.current?.click(); }}>Tải ảnh lên</button>
            {record.logoUrl && <button type="button" role="menuitem" className={`${menuItem} text-danger`} disabled={disabled} onClick={() => { close(); void remove("avatar"); }}>Xóa logo</button>}
          </>}</ImageMenu>
        </div>
      </div>
      <div className="min-w-0 flex-1 pt-3">
        <h2 className="break-words text-xl font-bold leading-tight">{name || "Hợp tác xã"}</h2>
        {short && <p className="mt-0.5 text-sm text-text-muted">{short}</p>}
        {record.status && <p className="mt-1.5"><StatusPill tone={record.status === "Completed" ? "success" : "neutral"}>{record.status === "Preliminary" ? "Sơ bộ" : record.status === "Completed" ? "Đã hoàn thiện" : record.status}</StatusPill></p>}
      </div>
    </div>
    <input ref={coverInput} type="file" accept={acceptedImageTypes.join(",")} aria-label="Chọn ảnh bìa" tabIndex={-1} className="sr-only" onChange={() => picked("cover", coverInput.current)} />
    <input ref={logoInput} type="file" accept={acceptedImageTypes.join(",")} aria-label="Chọn logo" tabIndex={-1} className="sr-only" onChange={() => picked("avatar", logoInput.current)} />
    {problem && <div className="px-4 sm:px-6"><ErrorNotice error={problem} /></div>}
    {crop && <ImageCropDialog file={crop.file} kind={crop.kind} pending={pending} error={error}
      onCancel={() => setCrop(undefined)} onSave={async (cropped) => { if (await onUpload(crop.kind, cropped)) setCrop(undefined); }} />}
  </section>;
}
