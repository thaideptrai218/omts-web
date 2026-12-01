"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/**
 * A step of the guide. `target` points at the part of the screen the step talks about and that part is lit up while the rest dims:
 * a CSS selector, or `text:Tạo người dùng` for the smallest visible button, link or heading whose text contains it.
 * A target that is not on the screen (yet) simply shows the step without the highlight.
 */
export type GuideStep = Readonly<{ title: string; text: string; target?: string }>;

type Box = Readonly<{ top: number; left: number; width: number; height: number }>;

const seenKey = (id: string) => `omts.guide.${id}.seen`;
const CHANGED = "omts-guide-changed";
const PAD = 6;
const CARD_WIDTH = 330;
const GAP = 12;

/** Storage can throw (private window, blocked site data); a guide that cannot remember simply keeps its "new" dot. */
function wasSeen(id: string) {
  try { return window.localStorage.getItem(seenKey(id)) === "1"; } catch { return false; }
}
function markSeen(id: string) {
  try { window.localStorage.setItem(seenKey(id), "1"); } catch { /* not remembered */ }
  window.dispatchEvent(new Event(CHANGED));
}
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(CHANGED, onChange); window.removeEventListener("storage", onChange); };
}

const neverChanges = () => () => {};

const visible = (element: Element) => { const box = element.getBoundingClientRect(); return box.width > 0 && box.height > 0; };

function findTarget(target: string | undefined): HTMLElement | null {
  if (!target) return null;
  try {
    if (target.startsWith("text:")) {
      const wanted = target.slice(5).trim().toLowerCase();
      const within = (root: ParentNode) => {
        let best: HTMLElement | null = null;
        for (const element of root.querySelectorAll<HTMLElement>("button, a, h1, h2, h3, label, th, summary")) {
          const text = (element.textContent ?? "").trim().toLowerCase();
          if (text.includes(wanted) && visible(element) && (!best || text.length < (best.textContent ?? "").trim().length)) best = element;
        }
        return best;
      };
      const main = document.querySelector("main");
      return (main && within(main)) || within(document);
    }
    const found = document.querySelector<HTMLElement>(target);
    return found && visible(found) ? found : null;
  } catch { return null; }
}

/** The lit part of the target. A target taller than the window (a table) is lit only down to where the card still fits below it. */
function measure(target: string | undefined, cardHeight: number): Box | null {
  const element = findTarget(target);
  if (!element) return null;
  const box = element.getBoundingClientRect();
  // Off to the side (a panel slid away): nothing to light, the step is only said.
  if (box.left >= window.innerWidth || box.right <= 0 || box.top >= window.innerHeight || box.bottom <= 0) return null;
  const top = box.top - PAD;
  let height = box.height + PAD * 2;
  const room = window.innerHeight - Math.max(top, 0) - cardHeight - GAP * 2;
  if (height > window.innerHeight * 0.5 && height > room) height = Math.max(room, 80) - Math.min(top, 0);
  return { top, left: box.left - PAD, width: box.width + PAD * 2, height };
}

/** The card goes where it does not cover the lit part: below, above, right or left of it; with no target it stays at the bottom right. */
function cardPlace(box: Box | null, cardHeight: number): { top?: number; left?: number; bottom?: number; right?: number } {
  if (!box || typeof window === "undefined") return { bottom: 72, right: 16 };
  const width = Math.min(CARD_WIDTH, window.innerWidth - 32);
  const maxLeft = window.innerWidth - width - 16, maxTop = Math.max(16, window.innerHeight - cardHeight - 16);
  const left = Math.max(16, Math.min(box.left, maxLeft)), top = Math.max(16, Math.min(box.top, maxTop));
  const bottom = box.top + box.height;
  // Whatever side is chosen, the card stays inside the window.
  if (bottom + GAP + cardHeight <= window.innerHeight) return { top: Math.max(16, Math.min(bottom + GAP, maxTop)), left };
  if (box.top - GAP - cardHeight >= 0) return { top: Math.min(box.top - GAP - cardHeight, maxTop), left };
  if (box.left + box.width + GAP + width <= window.innerWidth) return { top, left: Math.min(box.left + box.width + GAP, maxLeft) };
  if (box.left - GAP - width >= 0) return { top, left: Math.min(box.left - GAP - width, maxLeft) };
  return { bottom: 72, right: 16 };
}

/**
 * "Hướng dẫn": a round "?" button fixed at the bottom right (its name shows as a tooltip). It starts a short tour: one step at a time (Trước / Tiếp, dots for
 * the place in the tour), each step lighting up the part of the screen it explains. A dot on the button marks a guide not opened yet;
 * that is kept per screen `id` in this browser. Pure guidance: it never blocks or changes anything on the screen.
 */
export function ScreenGuide({ id, title = "Hướng dẫn", steps: allSteps, onlyPresent = false }: { id: string; title?: string; steps: readonly GuideStep[]; onlyPresent?: boolean }) {
  const seen = useSyncExternalStore(subscribe, () => wasSeen(id), () => true);
  const inBrowser = useSyncExternalStore(neverChanges, () => true, () => false);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  // With onlyPresent, the steps whose target is on the screen at the moment the guide opens.
  const [present, setPresent] = useState<readonly GuideStep[]>();
  const [cardHeight, setCardHeight] = useState(210);
  const card = useRef<HTMLElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const steps = (onlyPresent && present) || allSteps;
  const target = steps[Math.min(index, Math.max(steps.length - 1, 0))]?.target;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    // Starting to use the screen puts the guide away, so it never stays on top of a form or a table being worked on.
    const onPress = (event: Event) => {
      const at = event.target as Node;
      if (!card.current?.contains(at) && !toggle.current?.contains(at)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress, true);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPress, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const height = card.current?.offsetHeight || 210;
      setCardHeight(height);
      setBox(measure(target, height));
    };
    const first = window.requestAnimationFrame(() => {
      const element = findTarget(target);
      element?.scrollIntoView?.({ block: element.getBoundingClientRect().height > window.innerHeight * 0.5 ? "start" : "center", inline: "nearest", behavior: "smooth" });
      update();
    });
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { window.cancelAnimationFrame(first); window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [open, target]);
  if (!allSteps.length || !inBrowser) return null;
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;
  const lit = open ? box : null;
  const show = () => {
    const found = onlyPresent ? allSteps.filter((entry) => findTarget(entry.target)) : allSteps;
    setPresent(found.length ? found : allSteps.slice(0, 1));
    setIndex(0); setOpen(true); markSeen(id);
  };
  // In the body: inside a transformed or contained parent, "fixed" would be measured from that parent, not from the window.
  return createPortal(<>
    {lit && <div aria-hidden data-guide-spotlight className="pointer-events-none fixed z-[39] rounded-lg ring-2 ring-primary transition-all duration-200"
      style={{ top: lit.top, left: lit.left, width: lit.width, height: lit.height, boxShadow: "0 0 0 9999px rgba(12, 28, 48, 0.55)" }} />}
    {open && <section ref={card} role="dialog" aria-label={title} className="fixed z-[41] max-h-[calc(100dvh-96px)] overflow-y-auto rounded-control border border-border bg-surface p-4 shadow-xl"
      style={{ width: `min(${CARD_WIDTH}px, calc(100vw - 32px))`, ...cardPlace(lit, cardHeight) }}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-text-muted">{title} · Bước {index + 1}/{steps.length}</p>
        <button type="button" className="-mr-1 -mt-1 flex size-7 items-center justify-center rounded-full text-text-muted hover:bg-surface-subtle" aria-label="Đóng" onClick={() => setOpen(false)}>×</button>
      </div>
      <h2 className="mt-2 text-base font-semibold">{step.title}</h2>
      <p className="mt-1 text-sm text-text-muted">{step.text}</p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <ol className="flex gap-1.5" aria-hidden>
          {steps.map((entry, position) => <li key={entry.title} className={`size-2 rounded-full ${position === index ? "bg-primary" : "bg-border"}`} />)}
        </ol>
        <div className="flex gap-2">
          {index > 0 && <button type="button" className="rounded-control border border-border px-3 py-1.5 text-sm" onClick={() => setIndex(index - 1)}>Trước</button>}
          <button type="button" className="rounded-control bg-primary px-3 py-1.5 text-sm font-semibold text-white" onClick={() => (last ? setOpen(false) : setIndex(index + 1))}>{last ? "Xong" : "Tiếp"}</button>
        </div>
      </div>
    </section>}
    <button ref={toggle} data-guide-button="" type="button" aria-expanded={open} aria-label={open ? "Đóng hướng dẫn" : "Xem hướng dẫn"} onClick={() => (open ? setOpen(false) : show())}
      title={title}
      className="fixed bottom-4 right-4 z-40 flex size-11 items-center justify-center rounded-full bg-primary text-lg font-semibold text-white shadow-lg hover:brightness-95 sm:bottom-6 sm:right-6">
      <span aria-hidden>?</span>
      {!seen && <span aria-hidden className="absolute right-0.5 top-0.5 size-2.5 rounded-full bg-amber-300 ring-2 ring-primary" />}
    </button>
  </>, document.body);
}
