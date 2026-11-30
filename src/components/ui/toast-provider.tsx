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
import {
  createPausableTimer,
  type PausableTimer,
} from "@/components/ui/pausable-timer";

import Link from "next/link";
import { VietnameseValidationMessages } from "@/components/form/vietnamese-validation-messages";
import { InterfaceIcon } from "@/components/ui/interface-icon";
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
}: {
  message: ToastMessage;
  onDismiss(id: number): void;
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

  const hold = () => { timerRef.current?.pause(); countdown.current?.pause(); };
  const release = () => { timerRef.current?.resume(); if (countdown.current?.playState === "paused") countdown.current.play(); };

  const tone = message.tone ?? "info";

  return (
    <div
      ref={toastRef}
      className={`${styles.toast} ${styles[tone]}`}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) release();
      }}
      onFocusCapture={hold}
      onMouseEnter={hold}
      onMouseLeave={release}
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

  // A modal <dialog> sits in the top layer, above any z-index. As a popover the region joins that layer, and showing
  // it again for each new message keeps it above a dialog opened since.
  useEffect(() => {
    const region = regionRef.current;
    if (!region || typeof region.showPopover !== "function") return;
    region.popover = "manual";
    if (region.matches(":popover-open")) region.hidePopover();
    if (messages.length) region.showPopover();
  }, [messages]);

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
      <div ref={regionRef} aria-label="Thông báo hệ thống" className={styles.region} data-toast-region="">
        {messages.map((message) => (
          <ToastItem key={message.id} message={message} onDismiss={dismiss} />
        ))}
      </div>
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
