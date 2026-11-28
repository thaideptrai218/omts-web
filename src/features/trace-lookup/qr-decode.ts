/** Đọc mã QR từ một khung hình hoặc một ảnh, ngay trên máy người dùng (ảnh không gửi đi đâu). */

/** Vẽ nguồn lên canvas ở cạnh dài tối đa `limit` rồi giải mã. */
async function decodeAt(source: CanvasImageSource, width: number, height: number, limit: number): Promise<string | null> {
  const scale = Math.min(1, limit / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const { default: jsQR } = await import("jsqr");
  return jsQR(pixels.data, pixels.width, pixels.height)?.data ?? null;
}

export function decodeFrame(video: HTMLVideoElement): Promise<string | null> {
  return video.videoWidth ? decodeAt(video, video.videoWidth, video.videoHeight, 800) : Promise.resolve(null);
}

/** Ảnh chụp lớn hay mã chiếm một góc nhỏ đọc được ở cỡ khác nhau, nên thử vài cỡ. */
export async function decodeImageFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    for (const limit of [1000, 2000, 500]) {
      const text = await decodeAt(bitmap, bitmap.width, bitmap.height, limit);
      if (text) return text;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
