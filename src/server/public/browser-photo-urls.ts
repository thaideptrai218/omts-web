import "server-only";
import { resolvePhotoSource } from "./origin-photo-source";

/**
 * With local storage the API answers photo addresses relative to its own origin (/api/files/local/...), which the Web app does not serve, so an
 * address handed on unchanged shows a broken image. Every `photoUrl` and `photos[].url` of an answer is rewritten to a source the browser can load
 * (the signed photo proxy for backend files; an outside https storage link stays). An address that cannot be used safely is removed.
 */
export function withBrowserPhotos(value: unknown, backendOrigin: string): unknown {
  if (Array.isArray(value)) return value.map((entry) => withBrowserPhotos(entry, backendOrigin));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([name, entry]) => {
    if (name === "photoUrl" && typeof entry === "string") return [name, resolvePhotoSource(entry, backendOrigin)];
    if (name === "photos" && Array.isArray(entry)) return [name, entry.map((photo: unknown) => withBrowserPhoto(photo, backendOrigin))];
    return [name, withBrowserPhotos(entry, backendOrigin)];
  }));
}

function withBrowserPhoto(photo: unknown, backendOrigin: string): unknown {
  if (!photo || typeof photo !== "object" || !("url" in photo) || typeof photo.url !== "string") return photo;
  return { ...photo, url: resolvePhotoSource(photo.url, backendOrigin) ?? "" };
}
