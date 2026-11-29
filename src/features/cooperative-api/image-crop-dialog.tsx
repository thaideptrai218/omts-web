"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export type CropKind = "cover" | "avatar";

/** Frame ratio, output width and size limit of each picture; the cover is shown on the public page at 820x312. */
export const cropSpecs: Record<CropKind, { title: string; ratio: number; outputWidth: number; maxBytes: number; fileName: string; hint: string }> = {
  cover: { title: "Cắt ảnh bìa", ratio: 820 / 312, outputWidth: 1640, maxBytes: 5 * 1024 * 1024, fileName: "cover.jpg", hint: "Khung ảnh bìa 820 × 312." },
  avatar: { title: "Cắt ảnh đại diện", ratio: 1, outputWidth: 512, maxBytes: 2 * 1024 * 1024, fileName: "logo.jpg", hint: "Ảnh đại diện hiển thị hình tròn." },
};
export const acceptedImageTypes = ["image/png", "image/jpeg", "image/webp"];
const maxSourceBytes = 20 * 1024 * 1024;
const maxZoom = 4;

/** Returns a Vietnamese message when the picked file cannot be cropped, else undefined. */
export function imageFileProblem(file: File): string | undefined {
  if (!acceptedImageTypes.includes(file.type)) return "Hãy chọn ảnh PNG, JPEG hoặc WebP.";
  if (!file.size || file.size > maxSourceBytes) return "Ảnh quá lớn hoặc rỗng. Hãy chọn ảnh không quá 20 MB.";
  return undefined;
}

type Size = Readonly<{ width: number; height: number }>;
/** Largest crop box of the frame ratio that fits the image, shrunk by the zoom. */
function cropBox(image: Size, ratio: number, zoom: number) {
  const width = Math.min(image.width, image.height * ratio) / zoom;
  return { width, height: width / ratio };
}
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Canvas to JPEG, lowering the quality until it fits `maxBytes`. */
async function encode(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob | undefined> {
  for (const quality of [0.92, 0.82, 0.72, 0.6, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) return blob;
  }
  return undefined;
}

/**
 * Crop step before an upload: drag the picture to move it, the slider (or the arrow keys on the frame) to zoom and pan.
 * The crop is made on a canvas in the browser, so the server only ever receives the final JPEG.
 */
export function ImageCropDialog({ file, kind, pending, error: serverError, onCancel, onSave }: Readonly<{ file: File; kind: CropKind; pending: boolean; error?: string; onCancel(): void; onSave(cropped: File): void | Promise<void> }>) {
  const spec = cropSpecs[kind];
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [image, setImage] = useState<Size>(), [failed, setFailed] = useState(false), [error, setError] = useState<string>(), [encoding, setEncoding] = useState(false);
  const [zoom, setZoom] = useState(1), [center, setCenter] = useState({ x: 0, y: 0 });
  const element = useRef<HTMLImageElement>(null), frame = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; cx: number; cy: number; frameWidth: number } | null>(null);

  const box = image ? cropBox(image, spec.ratio, zoom) : undefined;
  // The crop box is kept inside the picture whatever the zoom or position was.
  const at = image && box ? { x: clamp(center.x, box.width / 2, image.width - box.width / 2), y: clamp(center.y, box.height / 2, image.height - box.height / 2) } : undefined;

  function loaded() {
    const picture = element.current;
    if (!picture?.naturalWidth || !picture.naturalHeight) { setFailed(true); return; }
    setImage({ width: picture.naturalWidth, height: picture.naturalHeight });
    setCenter({ x: picture.naturalWidth / 2, y: picture.naturalHeight / 2 });
  }
  function pan(dx: number, dy: number) {
    if (at) setCenter({ x: at.x + dx, y: at.y + dy });
  }
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!at || !frame.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, cx: at.x, cy: at.y, frameWidth: frame.current.getBoundingClientRect().width || 1 };
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || !box) return;
    const perPixel = box.width / start.frameWidth;
    setCenter({ x: start.cx - (event.clientX - start.x) * perPixel, y: start.cy - (event.clientY - start.y) * perPixel });
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!box) return;
    const step = box.width / 20;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[event.key];
    if (move) { event.preventDefault(); pan(...move); }
  }
  async function save() {
    const picture = element.current;
    if (!picture || !image || !box || !at || encoding || pending) return;
    setError(undefined); setEncoding(true);
    try {
      const width = Math.min(spec.outputWidth, Math.round(box.width)), height = Math.round(width / spec.ratio);
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) { setError("Trình duyệt không hỗ trợ cắt ảnh."); return; }
      context.fillStyle = "#fff"; context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, at.x - box.width / 2, at.y - box.height / 2, box.width, box.height, 0, 0, width, height);
      const blob = await encode(canvas, spec.maxBytes);
      if (!blob) { setError(`Ảnh sau khi cắt vẫn quá ${spec.maxBytes / 1024 / 1024} MB. Hãy chọn ảnh khác.`); return; }
      await onSave(new File([blob], spec.fileName, { type: "image/jpeg" }));
    } catch {
      setError("Không cắt được ảnh này. Hãy thử ảnh khác.");
    } finally { setEncoding(false); }
  }

  const busy = pending || encoding;
  return <Dialog open title={spec.title} size="md" dismissible={!busy} onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
    <div className="space-y-4">
      <p className="text-sm text-text-muted">{spec.hint} Kéo ảnh để chọn vùng hiển thị, dùng thanh bên dưới để phóng to.</p>
      <div className="mx-auto w-full" style={{ maxWidth: kind === "avatar" ? 320 : 640 }}>
        <div ref={frame} role="group" tabIndex={0} aria-label="Khung cắt ảnh" onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          className={`relative w-full touch-none select-none overflow-hidden bg-neutral-200 ring-1 ring-border ${kind === "avatar" ? "rounded-full" : "rounded-control"} ${at ? "cursor-grab active:cursor-grabbing" : ""}`} style={{ aspectRatio: String(spec.ratio) }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL, never optimisable */}
          <img ref={element} src={url} alt="" draggable={false} onLoad={loaded} onError={() => setFailed(true)}
            className="pointer-events-none absolute max-w-none"
            style={image && box && at ? { width: `${(image.width / box.width) * 100}%`, height: `${(image.height / box.height) * 100}%`, left: `${-((at.x - box.width / 2) / box.width) * 100}%`, top: `${-((at.y - box.height / 2) / box.height) * 100}%` } : { visibility: "hidden", width: "100%" }} />
          {!image && !failed && <p className="absolute inset-0 grid place-items-center text-sm text-text-muted" role="status">Đang tải ảnh...</p>}
        </div>
      </div>
      {failed && <p role="alert" className="text-sm text-danger">Không đọc được ảnh này. Hãy chọn ảnh PNG, JPEG hoặc WebP khác.</p>}
      <label className="flex items-center gap-3 text-sm font-medium">Phóng to
        <input type="range" min={1} max={maxZoom} step={0.01} value={zoom} disabled={!image || busy} onChange={(event) => setZoom(Number(event.target.value))} aria-label="Phóng to" className="flex-1 accent-primary" />
        <span className="w-12 text-right tabular-nums text-text-muted">{Math.round(zoom * 100)}%</span>
      </label>
      {(error ?? serverError) && <p role="alert" className="text-sm text-danger">{error ?? serverError}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <Button className="w-auto" variant="secondary" disabled={busy} onClick={onCancel}>Hủy</Button>
        <Button className="w-auto" isPending={busy} disabled={!image || failed} onClick={save}>Lưu ảnh</Button>
      </div>
    </div>
  </Dialog>;
}
