import type { BrowserLocation } from "@/features/work-day-plans/repository";

export type LocationOutcome = { status: "ok"; location: BrowserLocation } | { status: "denied" | "unavailable" | "timeout" | "unsupported" };

/** What a person is told when the browser gives no position; "denied" is the common one, so it says how to allow it. */
export const locationProblemText: Record<Exclude<LocationOutcome["status"], "ok">, string> = {
  denied: "Trình duyệt đã chặn vị trí. Hãy cho phép vị trí cho trang này (biểu tượng ổ khóa cạnh địa chỉ) rồi bấm lại.",
  unavailable: "Chưa lấy được vị trí của thiết bị. Hãy bật định vị (GPS) rồi thử lại.",
  timeout: "Lấy vị trí quá lâu. Hãy ra nơi thoáng hơn hoặc bật định vị rồi thử lại.",
  unsupported: "Trình duyệt này không hỗ trợ lấy vị trí. Hãy dùng trình duyệt khác hoặc mở điểm danh trong Mini App.",
};

/** Asks the browser for the position of this device once (the person's own answer to the permission prompt decides); never rejects. */
export function readBrowserLocation(): Promise<LocationOutcome> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve({ status: "unsupported" });
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ status: "ok", location: { lat: coords.latitude, lng: coords.longitude, accuracy: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy * 10) / 10 : null } }),
      (error) => resolve({ status: error.code === error.PERMISSION_DENIED ? "denied" : error.code === error.TIMEOUT ? "timeout" : "unavailable" }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}
