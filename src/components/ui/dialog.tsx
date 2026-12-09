"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useDocumentScrollLock } from "./use-document-scroll-lock";

type DialogProps = Readonly<{
  children: ReactNode;
  description?: string;
  dismissible?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onOpenChange(open: boolean): void;
  onCloseRequest?(): void;
  open: boolean;
  mobileLayout?: "fullscreen" | "compact";
  /** `full` fills the whole screen (a tablet that shows a QR code); the others are centred cards. */
  size?: "md" | "lg" | "xl" | "full";
  title: string;
  /** Beside the title in the header row (a status pill, a code chip). */
  titleAside?: ReactNode;
}>;

const dialogWidthStyles = {
  md: "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl rounded-card",
  lg: "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl rounded-card",
  xl: "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-6xl rounded-card",
  full: "m-0 h-dvh max-h-dvh w-full max-w-none rounded-none",
} as const;

const focusableSelector = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function keepFocusInsideDialog(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;

  const focusableElements = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(focusableSelector),
  ).filter((element) => element.offsetParent !== null);
  const firstElement = focusableElements[0];
  const lastElement = focusableElements.at(-1);

  if (!firstElement || !lastElement) return;

  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
}

export function Dialog({
  children,
  description,
  dismissible = true,
  initialFocusRef,
  onOpenChange,
  onCloseRequest,
  open,
  mobileLayout = "fullscreen",
  size = "md",
  title,
  titleAside,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useDocumentScrollLock(open);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      // Native close restores focus before React removes the modal/opener.
      if (dialog?.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let focusTimer: number | undefined;

    if (open) {
      if (!dialog.open) dialog.showModal();
      focusTimer = window.setTimeout(() => {
        const focusTarget =
          initialFocusRef?.current ??
          dialog.querySelector<HTMLElement>("[data-dialog-initial-focus]");
        focusTarget?.focus();
      }, 0);
    }
    if (!open && dialog.open) dialog.close();

    return () => {
      if (focusTimer !== undefined) window.clearTimeout(focusTimer);
    };
  }, [initialFocusRef, open]);

  return (
    <dialog
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={`${dialogWidthStyles[size]} overflow-y-auto overscroll-contain whitespace-normal border border-border bg-surface p-0 text-text shadow-2xl backdrop:bg-slate-950/45 open:motion-safe:animate-[omts-dialog-enter_220ms_cubic-bezier(0.22,1,0.36,1)_both] ${mobileLayout === "fullscreen" && size !== "full" ? "max-sm:m-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-none max-sm:rounded-none" : ""}`}
      onCancel={(event) => {
        event.preventDefault();
        // React also propagates cancel to ancestor dialogs. Escape belongs only
        // to the topmost dialog; closing its parent would discard the editor.
        event.stopPropagation();
        // A dialog that is not dismissible (a running request, a one-time secret) ignores Escape unless it supplies its own close handler.
        if (onCloseRequest) onCloseRequest();
        else if (dismissible) onOpenChange(false);
      }}
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) {
          onOpenChange(false);
        }
      }}
      onKeyDown={keepFocusInsideDialog}
      ref={dialogRef}
    >
      <div className="p-5 sm:p-6">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 bg-surface pb-3">
          <div className={titleAside ? "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5" : undefined}>
            <h2 className="text-xl font-semibold tracking-tight" id={titleId}>
              {title}
            </h2>
            {titleAside}
            {description && (
              <p className="mt-2 leading-6 text-text-muted" id={descriptionId}>
                {description}
              </p>
            )}
          </div>

          {/* A dialog that is not dismissible (a running request, a one-time secret) shows no close button unless it supplies its own close handler, which may confirm unsaved changes. */}
          {(dismissible || onCloseRequest) && (
            <button
              aria-label="Đóng hộp thoại"
              className="grid size-9 shrink-0 place-items-center rounded-control text-2xl leading-none text-text-muted transition hover:bg-surface-subtle hover:text-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              onClick={() => onCloseRequest ? onCloseRequest() : onOpenChange(false)}
              type="button"
            >
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
