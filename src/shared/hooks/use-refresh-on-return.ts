"use client";
import { useEffect, useRef } from "react";

/** A return within this time after the last read does not read again (switching windows back and forth stays cheap). */
const MIN_GAP_MS = 10_000;

/**
 * Calls `refresh` when the user comes back to the page: the browser tab is shown again or the window gets focus again.
 * Data another user changed meanwhile then appears without a reload. It stays quiet while a dialog is open, so a form being
 * filled in is never re-read underneath the user. `enabled: false` turns it off (for example while nothing is loaded yet).
 */
export function useRefreshOnReturn(refresh: () => void, enabled = true) {
  const latest = useRef(refresh), last = useRef(0);
  useEffect(() => { latest.current = refresh; }, [refresh]);
  useEffect(() => {
    if (!enabled) return;
    last.current = Date.now();
    const back = () => {
      if (document.visibilityState !== "visible" || Date.now() - last.current < MIN_GAP_MS) return;
      if (document.querySelector("dialog[open], [role='dialog'][aria-modal='true']")) return;
      last.current = Date.now();
      latest.current();
    };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => { window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); };
  }, [enabled]);
}
