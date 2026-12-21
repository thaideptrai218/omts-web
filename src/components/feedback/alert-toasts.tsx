"use client";
import { useEffect } from "react";
import { useToast } from "@/components/ui/toast-provider";
import { alertToastKind } from "./alert-toast-kind";
import { focusNamedField } from "./focus-named-field";

const ALERT = '[role="alert"]';
// The toasts themselves, and full-page fallbacks that are already all the user sees.
const IGNORED = "[data-toast-region], [data-no-toast]";
// Buttons that only open, pick or switch something: pressing one is not an attempt to do the work of the form.
const NOT_AN_ACTION = "[aria-expanded], [aria-haspopup], [aria-pressed], [role='option'], [role='tab'], [role='combobox'], [role='listbox'] *, [role='menu'] *, [role='grid'] *";
// Alerts that must stay on screen: they belong to one row or field, or carry a way out.
const OWN_PLACE = "li, td, th, label";
const CONTROLS = "button, a, input, select, textarea";

/** A short refusal of what the user just tried, which the toast can say in place of the box on the screen. */
function replaceableByToast(alert: Element) {
  if (alert.closest(OWN_PLACE) || alert.querySelector(CONTROLS)) return false;
  return !alert.id || !document.querySelector(`[aria-describedby~="${alert.id}"], [aria-errormessage="${alert.id}"]`);
}

/** The message of an alert without its buttons and links ("Tải lại", "Về tổng quan"). */
function alertText(element: Element) {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll("button, a, svg, [aria-hidden='true']").forEach((node) => node.remove());
  const blocks = copy.querySelectorAll("p, li");
  const parts = blocks.length ? Array.from(blocks, (node) => node.textContent) : [copy.textContent];
  return parts.map((part) => part?.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}

/**
 * Says every alert that appears on a screen as a toast in the top right corner. A form shows its error at the top
 * while the confirm button is at the bottom, so without this the user may not see why nothing happened.
 * An error answering a button pressed in a form or dialog is shown by the toast only (the box stays for screen readers),
 * and is said again each time the button is pressed. Other alerts, such as a list that failed to load, also stay visible.
 */
export function AlertToasts() {
  const { notify } = useToast();
  useEffect(() => {
    const announced = new WeakMap<Element, string>();
    const waiting = new Set<Element>();
    let flushTimer: ReturnType<typeof setTimeout> | undefined, actionTimer: ReturnType<typeof setTimeout> | undefined;
    let lastShown = 0;
    // The form or dialog the user last pressed an action button in.
    let acted: Element | undefined;

    function show(messages: readonly string[]) {
      const visible = document.querySelector("[data-toast-region]")?.textContent ?? "";
      // A screen that raises its own toast for the same failure must not get a second one.
      const fresh = [...new Set(messages)].filter((message) => message && !visible.includes(message));
      if (!fresh.length) return;
      const description = fresh.join("\n");
      lastShown = Date.now();
      notify({ ...alertToastKind(description), description });
    }

    function flush() {
      const messages: string[] = [];
      for (const element of waiting) {
        if (!element.isConnected || element.closest(IGNORED)) continue;
        const text = alertText(element);
        element.toggleAttribute("data-toasted", !!text && !!acted?.contains(element) && replaceableByToast(element));
        if (announced.get(element) === text) continue;
        announced.set(element, text);
        messages.push(text);
        // A refusal that names a field of the form just submitted takes the user to that field.
        if (acted?.contains(element)) focusNamedField(text, acted);
      }
      waiting.clear();
      show(messages);
    }

    function collect(node: Node) {
      const element = node instanceof Element ? node : node.parentElement;
      if (!element) return;
      const own = element.closest(ALERT);
      if (own) waiting.add(own);
      if (node instanceof Element) node.querySelectorAll(ALERT).forEach((child) => waiting.add(child));
    }

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "childList") record.addedNodes.forEach(collect);
        else collect(record.target);
      }
      if (!waiting.size) return;
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flush, 80);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    // Trying again with the same mistake changes nothing on screen, so the errors still there are said once more.
    function onAction(scope: Element) {
      acted = scope;
      const actedAt = Date.now();
      clearTimeout(actionTimer);
      actionTimer = setTimeout(() => {
        if (lastShown >= actedAt || !scope.isConnected) return;
        const alerts = Array.from(scope.querySelectorAll(ALERT)).filter((alert) => !alert.closest(IGNORED));
        for (const alert of alerts) if (replaceableByToast(alert)) alert.setAttribute("data-toasted", "");
        show(alerts.map(alertText));
      }, 400);
    }
    function onSubmit(event: Event) {
      const form = event.target as Element;
      onAction(form.closest("dialog") ?? form);
    }
    function onClick(event: Event) {
      const button = (event.target as Element).closest?.("button, input[type='submit']");
      if (!button || button.closest(IGNORED) || button.matches(NOT_AN_ACTION)) return;
      const scope = button.closest("dialog") ?? button.closest("form");
      if (scope) onAction(scope);
    }
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("click", onClick, true);

    return () => {
      observer.disconnect();
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onClick, true);
      clearTimeout(flushTimer);
      clearTimeout(actionTimer);
    };
  }, [notify]);
  return null;
}
