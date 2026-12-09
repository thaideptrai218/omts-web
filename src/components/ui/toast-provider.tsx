"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  createPausableTimer,
  type PausableTimer,
} from "@/components/ui/pausable-timer";

import Link from "next/link";
import { VietnameseValidationMessages } from "@/components/form/vietnamese-validation-messages";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useToastLayer } from "@/components/ui/use-toast-layer";
import styles from "./toast-provider.module.css";

type ToastTone = "danger" | "info" | "success" | "warning";

type ToastInput = Readonly<{
  action?: Readonly<{ label: string; href: string }>;
  description?: string;
  durationMs?: number;
  title: string;
  tone?: ToastTone;
}>;

type ToastMessage = ToastInput & Readonly<{ id: number }>;

type ToastContextValue = Readonly<{
  notify(toast: ToastInput): void;
}>;

const ToastContext = createContext<ToastContextValue | null>(null);

/** Errors and warnings stay longer so they can be read (hovering pauses them); a success only confirms what the user just did. */
const defaultDuration: Record<ToastTone, number> = { danger: 5000, warning: 5000, info: 4000, success: 3500 };

function ToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === "success") return <InterfaceIcon name="check" className="" />;
  if (tone === "danger") return <InterfaceIcon name="close" className="" />;
  return <span>{tone === "warning" ? "!" : "i"}</span>;
}

function ToastItem({
  message,
  onDismiss,
  placement,
}: {
  message: ToastMessage;
  onDismiss(id: number): void;
  placement: number;
}) {
  const timerRef = useRef<PausableTimer | null>(null);
  const toastRef = useRef<HTMLDivElement>(null), barRef = useRef<HTMLSpanElement>(null);
  const countdown = useRef<Animation | null>(null);
  const duration = message.durationMs ?? defaultDuration[message.tone ?? "info"];

  /** Slides the toast out before removing it; without the animation API, or with reduced motion, it goes at once. */
  const leave = useCallback(() => {
    const toast = toastRef.current;
    if (!toast || typeof toast.animate !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      onDismiss(message.id);
      return;
    }
    const out = toast.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(calc(100% + 24px))" }], { duration: 220, easing: "ease-in", fill: "forwards" });
    out.onfinish = () => onDismiss(message.id);
  }, [message.id, onDismiss]);

  useEffect(() => {
    const timer = createPausableTimer(leave, duration);
    timerRef.current = timer;
    // Not a CSS animation: that one would start over when the region is shown again for a newer toast.
    countdown.current = barRef.current?.animate?.([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration, fill: "forwards" }) ?? null;

    return () => {
      timer.cancel();
      timerRef.current = null;
      countdown.current?.cancel();
      countdown.current = null;
    };
  }, [duration, leave]);

  // The countdown waits while the toast is pointed at or holds the focus, and goes on once neither is true.
  const hovered = useRef(false), focused = useRef(false);
  const sync = useCallback(() => {
    if (hovered.current || focused.current) { timerRef.current?.pause(); countdown.current?.pause(); return; }
    timerRef.current?.resume();
    if (countdown.current?.playState === "paused") countdown.current.play();
  }, []);
  const hover = (value: boolean) => { hovered.current = value; sync(); };

  // Moved into or out of a dialog: the browser may not report that the pointer or focus left. Moving the pointer again holds it.
  useEffect(() => {
    hovered.current = false;
    focused.current = !!toastRef.current?.contains(document.activeElement);
    sync();
  }, [placement, sync]);

  const tone = message.tone ?? "info";

  return (
    <div
      ref={toastRef}
      className={`${styles.toast} ${styles[tone]}`}
      onBlurCapture={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        focused.current = false;
        sync();
      }}
      onFocusCapture={() => { focused.current = true; sync(); }}
      onMouseEnter={() => hover(true)}
      onMouseMove={() => { if (!hovered.current) hover(true); }}
      onMouseLeave={() => hover(false)}
      role={tone === "danger" ? "alert" : "status"}
    >
      <span className={styles.icon} aria-hidden="true"><ToneIcon tone={tone} /></span>
      <div className={styles.body}>
        <p className={styles.title}>{message.title}</p>
        {message.description && <p className={styles.description}>{message.description}</p>}
        {message.action && <Link className="mt-1 inline-flex min-h-8 items-center font-semibold underline underline-offset-4" href={message.action.href} onClick={() => onDismiss(message.id)}>{message.action.label}</Link>}
      </div>
      <button aria-label="Đóng thông báo" className={styles.close} onClick={leave} type="button">
        <InterfaceIcon name="close" className="" aria-hidden="true" />
      </button>
      <span ref={barRef} className={styles.countdown} aria-hidden="true" />
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<readonly ToastMessage[]>([]);
  const nextId = useRef(0);
  const regionRef = useRef<HTMLDivElement>(null);

  const { host, placement } = useToastLayer();
  const newestId = messages.at(-1)?.id ?? 0, empty = !messages.length;

  // A modal <dialog> sits in the top layer, above any z-index. As a popover the region joins that layer; it is shown
  // again for each new message and after each move, so it stays above popovers opened since. Not while it holds the
  // focus: hiding it would drop the focus.
  useEffect(() => {
    const region = regionRef.current;
    if (!region || typeof region.showPopover !== "function") return;
    // A dialog that closes in the same update as a toast takes the region with it for a moment: the region is detached until
    // the layer moves it back to the page, and showPopover() throws on a detached element. The move bumps `placement`, which runs this again.
    if (!region.isConnected) return;
    region.popover = "manual";
    try {
      if (region.matches(":popover-open")) {
        if (!empty && region.contains(document.activeElement)) return;
        region.hidePopover();
      }
      if (!empty) region.showPopover();
    } catch { /* The toasts stay on the page, only without the top layer. */ }
  }, [empty, host, newestId, placement]);

  const dismiss = useCallback((id: number) => {
    setMessages((current) => current.filter((message) => message.id !== id));
  }, []);

  const notify = useCallback((input: ToastInput) => {
    nextId.current += 1;
    const message = { ...input, id: nextId.current };
    setMessages((current) => [...current.slice(-2), message]);
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      <VietnameseValidationMessages />
      {children}
      {host && createPortal(
        <div ref={regionRef} aria-label="Thông báo hệ thống" className={styles.region} data-toast-region="">
          {messages.map((message) => (
            <ToastItem key={message.id} message={message} onDismiss={dismiss} placement={placement} />
          ))}
        </div>,
        host,
      )}
    </ToastContext.Provider>
  );
}

/** Like useToast, but undefined outside a ToastProvider: for optional notices that must not break a screen rendered without one. */
export function useOptionalToast(): ToastContextValue | undefined {
  return useContext(ToastContext) ?? undefined;
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider.");

  return context;
}
