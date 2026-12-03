import { useEffect, useRef } from "react";

/** How long after opening the detail may still grow (its data is loading) and the row is brought up again. */
const SETTLE_MS = 2000;

/**
 * Scrolls the list so the row just opened sits right under the column headings, with its detail below, and nobody has to scroll to read it.
 * The detail usually grows after loading, so the position is corrected for a short while; the first wheel, touch, click or key stops that.
 */
export function useRevealOpenRow() {
  const detail = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const row = detail.current;
    // A table inside an open detail keeps the page where it is: only the rows of the list itself move.
    if (!row || row.closest("table")?.parentElement?.closest("td")) return;
    let scroller = row.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller || typeof scroller.scrollBy !== "function") return;
    const box = scroller;
    const reveal = () => {
      const opened = row.previousElementSibling ?? row;
      const headings = row.closest("table")?.tHead?.getBoundingClientRect().height ?? 0;
      const distance = opened.getBoundingClientRect().top - box.getBoundingClientRect().top - headings;
      if (Math.abs(distance) > 1) box.scrollBy({ top: distance, behavior: "auto" });
    };
    reveal();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(row);
    const stop = () => observer.disconnect();
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    events.forEach(event => box.addEventListener(event, stop, { passive: true }));
    const timer = setTimeout(stop, SETTLE_MS);
    return () => { stop(); clearTimeout(timer); events.forEach(event => box.removeEventListener(event, stop)); };
  }, []);
  return detail;
}
