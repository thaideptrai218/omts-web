"use client";
import { useEffect } from "react";
import { fieldProblem, isCheckable, isMissing, problemTitle, shownElement, type FormField } from "./field-problem";

const MARK = "data-field-problem";
const GAP = 8;
// Buttons that finish or move on with a form; pointing at one lists what is still wrong.
const CONFIRMS = /^(\+\s*)?(Lưu|Xác nhận|Tạo|Tiếp|Thêm|Hoàn thành|Ghi|Gửi|Lập|Chốt|Thanh toán|Đồng ý|Công bố|Đăng nhập)/;

/** What one form or dialog is judged as a whole. */
const rootOf = (element: Element) => element.closest("dialog") ?? element.closest("form");

/**
 * Says what is missing or wrong while a form is filled in, instead of only after the confirm button. Nothing is said about a form the person
 * has not started: a field is marked when they leave it after changing it, pointing at the confirm button lists what is still wrong once
 * something was entered, and pressing that button marks every field left out. A marked field has an orange border and its reason on pointing
 * or focus. It only reads the `required`, pattern, range and "*" rules visible on the screen; rules checked by the form or the server still
 * answer on submit.
 */
export function FieldHints() {
  useEffect(() => {
    // Which field each marked element stands for.
    const owners = new WeakMap<Element, FormField>();
    // Fields the person changed, forms they started filling, and forms whose confirm button they pressed.
    const edited = new WeakSet<Element>(), started = new WeakSet<Element>(), pressed = new WeakSet<Element>();
    let tip: HTMLDivElement | undefined, anchor: Element | undefined, leaveTimer: ReturnType<typeof setTimeout> | undefined;

    function hide() {
      tip?.remove();
      tip = undefined;
      anchor = undefined;
    }

    function show(at: Element, title: string, lines: readonly string[]) {
      hide();
      anchor = at;
      tip = document.createElement("div");
      tip.className = "omts-field-tip";
      tip.setAttribute("role", "tooltip");
      const heading = document.createElement("strong");
      heading.textContent = title;
      tip.append(heading, ...lines.map((line) => Object.assign(document.createElement("span"), { textContent: line })));
      document.body.append(tip);
      // In the top layer, so a dialog does not cover it.
      if (typeof tip.showPopover === "function") {
        tip.popover = "manual";
        try { tip.showPopover(); } catch { /* Detached while its dialog closes: the tip stays an ordinary element. */ }
      }
      const from = at.getBoundingClientRect(), above = from.top - GAP - tip.offsetHeight >= 8;
      tip.style.left = `${Math.max(8, Math.min(from.left, window.innerWidth - tip.offsetWidth - 8))}px`;
      tip.style.top = `${above ? from.top - GAP - tip.offsetHeight : from.bottom + GAP}px`;
    }

    /** Marks or clears one field and answers its problem. */
    function judge(field: FormField) {
      const element = shownElement(field), problem = fieldProblem(field);
      element.toggleAttribute(MARK, !!problem);
      if (problem) owners.set(element, field);
      else if (anchor === element) hide();
      return problem;
    }

    function pointedAt(target: EventTarget | null) {
      if (!(target instanceof Element)) return;
      const marked = target.closest(`[${MARK}]`);
      if (marked) {
        const field = owners.get(marked);
        const problem = field && judge(field);
        if (field && problem && anchor !== marked) show(marked, problemTitle(field), [problem]);
        return;
      }
      const confirm = confirmAt(target);
      if (!confirm || !(started.has(confirm.root) || pressed.has(confirm.root))) return;
      const wrong = judgeAll(confirm.root);
      if (!wrong.length || anchor === confirm.button) return;
      const verb = wrong.every(({ field }) => isMissing(field)) ? "nhập" : "sửa";
      show(confirm.button, `Còn ${wrong.length} chỗ cần ${verb}`, [...new Set(wrong.map(({ problem }) => problem))].slice(0, 6));
    }

    /** The confirm button under the target and the whole dialog (not only an inner form) it confirms. */
    function confirmAt(target: Element) {
      const button = target.closest("button, input[type='submit']");
      const root = button && rootOf(button);
      return button && root && CONFIRMS.test((button.textContent || (button as HTMLInputElement).value || "").trim()) ? { button, root } : undefined;
    }

    /** Marks every shown field of a form and answers those with a problem. */
    function judgeAll(root: Element) {
      return Array.from(root.querySelectorAll("input, select, textarea")).filter(isCheckable)
        .filter((field) => shownElement(field).getClientRects().length > 0)
        .map((field) => ({ field, problem: judge(field) })).filter(({ problem }) => problem);
    }

    const onOver = (event: Event) => { clearTimeout(leaveTimer); pointedAt(event.target); };
    const onOut = (event: MouseEvent) => {
      if (anchor && !anchor.contains(event.relatedTarget as Node | null)) leaveTimer = setTimeout(hide, 60);
    };
    const onFocusOut = (event: FocusEvent) => {
      const field = event.target;
      if (anchor === field) hide();
      if (!isCheckable(field)) return;
      // A list or calendar of the field takes the focus while the person is still choosing.
      setTimeout(() => {
        const active = document.activeElement;
        if (!field.isConnected || active === field || active?.closest("[role='listbox'], [role='grid'], [role='menu']") || field.parentElement?.contains(active)) return;
        const root = rootOf(field);
        if (edited.has(field) || (root && pressed.has(root))) judge(field);
      }, 200);
    };
    // Fixing a field clears its mark as the person types or picks.
    const onEdit = (event: Event) => {
      const field = event.target;
      if (!isCheckable(field)) return;
      const root = rootOf(field);
      edited.add(field);
      if (root) started.add(root);
      if (!shownElement(field).hasAttribute(MARK)) return;
      const problem = judge(field), element = shownElement(field);
      if (anchor === element && problem) show(element, problemTitle(field), [problem]);
    };
    const onClick = (event: Event) => {
      hide();
      const confirm = event.target instanceof Element ? confirmAt(event.target) : undefined;
      if (!confirm) return;
      pressed.add(confirm.root);
      judgeAll(confirm.root);
    };

    const events: [string, (event: never) => void][] = [
      ["pointerover", onOver], ["focusin", onOver], ["mouseout", onOut], ["focusout", onFocusOut], ["input", onEdit], ["change", onEdit], ["click", onClick], ["scroll", hide],
    ];
    for (const [name, handler] of events) document.addEventListener(name, handler as EventListener, true);
    return () => {
      for (const [name, handler] of events) document.removeEventListener(name, handler as EventListener, true);
      clearTimeout(leaveTimer);
      hide();
    };
  }, []);
  return null;
}
