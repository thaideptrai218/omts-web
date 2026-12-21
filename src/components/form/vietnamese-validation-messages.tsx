"use client";
import { useEffect } from "react";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** The visible name of a field: its aria-label, else its <label> text without nested controls and the required asterisk. */
export function fieldName(field: Field): string {
  const own = field.getAttribute("aria-label")?.trim();
  if (own) return own;
  const label = field.labels?.[0];
  if (label) {
    const copy = label.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("select, input, textarea, button, ul, [aria-hidden='true']").forEach(node => node.remove());
    const text = copy.textContent?.replace(/[*:]/g, "").replace(/\s+/g, " ").trim();
    if (text) return text;
  }
  return "";
}

/** Vietnamese text for the first failed constraint, or "" when the browser's own message should stay (a custom one is already set, or it is valid). */
export function vietnameseValidationMessage(field: Field): string {
  const { validity } = field;
  if (validity.customError || validity.valid) return "";
  const name = fieldName(field), subject = name ? ` ${name.charAt(0).toLowerCase()}${name.slice(1)}` : "";
  if (validity.valueMissing) {
    if (field instanceof HTMLSelectElement) return `Vui lòng chọn${subject || " một mục trong danh sách"}.`;
    if (field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")) return `Vui lòng đánh dấu${subject || " lựa chọn này"}.`;
    return `Vui lòng nhập${subject || " thông tin này"}.`;
  }
  // Every other rule names the field it is about ("Ô “Số người cần”: phải từ 1 trở lên."), so a list of problems says where each one is.
  const where = name ? `Ô “${name}”: ` : "", min = field.getAttribute("min"), max = field.getAttribute("max");
  const range = min && max ? `phải từ ${min} đến ${max}` : undefined;
  if (validity.typeMismatch) return field instanceof HTMLInputElement && field.type === "email" ? `${where}email chưa đúng dạng, ví dụ ten@example.com.` : `${where}chưa đúng dạng.`;
  if (validity.patternMismatch) return `${where}chưa đúng dạng${field.title ? `: ${field.title}` : ""}.`;
  if (validity.tooShort) return `${where}cần ít nhất ${field.getAttribute("minlength")} ký tự.`;
  if (validity.tooLong) return `${where}tối đa ${field.getAttribute("maxlength")} ký tự.`;
  if (validity.rangeUnderflow) return `${where}${range ?? `phải từ ${min} trở lên`}.`;
  if (validity.rangeOverflow) return `${where}${range ?? `tối đa ${max}`}.`;
  if (validity.badInput) return `${where}${field instanceof HTMLInputElement && /date|time|month/.test(field.type) ? "ngày giờ chưa đúng, hãy chọn lại" : "chỉ nhập số"}.`;
  if (validity.stepMismatch) return `${where}${stepText(field.getAttribute("step"))}.`;
  return "";
}

/** What a `step` allows, in words: whole numbers, at most N decimals, or multiples of the step. */
function stepText(step: string | null): string {
  if (!step || step === "1") return "chỉ nhập số nguyên";
  const decimals = /^0\.(0*)1$/.exec(step);
  if (decimals) return `tối đa ${decimals[1].length + 1} chữ số thập phân`;
  return `phải là bội số của ${step}`;
}

/**
 * Browsers word their "required field" bubbles in the browser's own language ("Please select an item in the list."). The `invalid` event does not
 * bubble but can be captured, so one document listener gives every form, shared or not, a Vietnamese message. The message is cleared right after
 * the bubble is built, so it can never go stale when the value is later changed from code.
 */
export function useVietnameseValidationMessages() {
  useEffect(() => {
    const onInvalid = (event: Event) => {
      const field = event.target as Field;
      if (typeof field.setCustomValidity !== "function") return;
      const message = vietnameseValidationMessage(field);
      if (!message) return;
      field.setCustomValidity(message);
      setTimeout(() => field.setCustomValidity(""), 0);
    };
    document.addEventListener("invalid", onInvalid, true);
    return () => document.removeEventListener("invalid", onInvalid, true);
  }, []);
}

/** Mounted once under the root layout. */
export function VietnameseValidationMessages() {
  useVietnameseValidationMessages();
  return null;
}
