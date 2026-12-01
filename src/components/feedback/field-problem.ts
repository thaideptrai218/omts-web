import { fieldName, vietnameseValidationMessage } from "@/components/form/vietnamese-validation-messages";

export type FormField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const UNCHECKED_TYPES = new Set(["hidden", "button", "submit", "reset", "search", "file", "range", "color"]);

/** A field a person fills in: inside a form or dialog, and open to editing. */
export function isCheckable(node: EventTarget | null): node is FormField {
  if (!(node instanceof HTMLInputElement || node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement)) return false;
  if (node instanceof HTMLInputElement && UNCHECKED_TYPES.has(node.type)) return false;
  return !node.matches(":disabled") && !("readOnly" in node && node.readOnly) && !!node.closest("form, dialog");
}

/** The label marks a required field with "*", also on fields whose form checks them itself instead of with `required`. */
function starred(field: FormField) {
  const text = field.getAttribute("aria-label") ?? field.labels?.[0]?.textContent ?? "";
  return text.includes("*");
}

/** What is wrong with the value as it stands, in Vietnamese; "" when nothing the screen itself can tell. */
export function fieldProblem(field: FormField): string {
  // An aria-label may carry the required "*" of its visible label.
  if (!field.validity.valid) return (vietnameseValidationMessage(field) || field.validationMessage).replace(/ ?\*(?=[.\s])/g, "");
  const toggle = field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio");
  if (toggle || field.value.trim() || !starred(field)) return "";
  const name = fieldName(field).replace(/\s*\*$/, ""), subject = name ? name.charAt(0).toLowerCase() + name.slice(1) : "thông tin này";
  return `Vui lòng ${field instanceof HTMLSelectElement ? "chọn" : "nhập"} ${subject}.`;
}

/** The element the person sees for a field: a SelectBox keeps its real <select> hidden beside its button. */
export function shownElement(field: FormField): HTMLElement {
  if (!field.classList.contains("omts-select-native")) return field;
  return field.parentElement?.querySelector<HTMLElement>("button") ?? field;
}
