"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import styles from "./plans.module.css";

const GAP = 8;

/**
 * A warning of a row: only a ⚠ icon, never an extra line under the row, so every row keeps one height. Pointing at it, focusing it or
 * tapping it shows the sentences at once (the browser's own tooltip waits about a second). Nothing is shown without a warning.
 */
export function WarningMark({ warnings }: { warnings: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const mark = useRef<HTMLSpanElement>(null), tip = useRef<HTMLSpanElement>(null);
  const id = useId();

  // Above the icon, below it when there is no room, never past the sides of the window. The popover layer keeps it from being
  // cut by the scrolling table and puts it above a dialog.
  const place = useCallback(() => {
    const from = mark.current?.getBoundingClientRect(), box = tip.current;
    if (!from || !box) return;
    if (typeof box.showPopover === "function" && !box.matches(":popover-open")) box.showPopover();
    const width = box.offsetWidth, height = box.offsetHeight, above = from.top - GAP - height >= 8;
    box.style.left = `${Math.max(8, Math.min(from.right - width, window.innerWidth - width - 8))}px`;
    box.style.top = `${above ? from.top - GAP - height : from.bottom + GAP}px`;
    box.dataset.side = above ? "above" : "below";
  }, []);

  useLayoutEffect(() => { if (open) place(); }, [open, place, warnings]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); setOpen(false); } };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); window.removeEventListener("keydown", onKey, true); };
  }, [open, place]);

  if (!warnings.length) return null;
  const show = () => setOpen(true), hide = () => setOpen(false);
  return <>
    <span ref={mark} role="img" tabIndex={0} className={styles.warnMark} aria-label={`Cảnh báo: ${warnings.join(" ")}`} aria-describedby={open ? id : undefined}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onClick={show}>⚠</span>
    {open && <span ref={tip} id={id} role="tooltip" popover="manual" className={styles.warnTip}>
      <strong>{warnings.length > 1 ? `${warnings.length} cảnh báo` : "Cảnh báo"}</strong>
      {warnings.map((warning) => <span key={warning}>{warning}</span>)}
    </span>}
  </>;
}
