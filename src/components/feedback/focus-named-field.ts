import { fieldName } from "@/components/form/vietnamese-validation-messages";
import { namedFieldLabel } from "@/shared/messages/failure-text";
import { isCheckable, shownElement } from "./field-problem";

const fold = (text: string) => text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * A failure that names a field (`Ô “Số lượng” …`) moves the focus to that field of the form or dialog the user was working in and scrolls it
 * into view, so they land where the problem is. Nothing happens when the label is not on screen or the focus is already in that field.
 */
export function focusNamedField(message: string, scope: Element | undefined): boolean {
  const label = namedFieldLabel(message);
  if (!label || !scope?.isConnected) return false;
  const wanted = fold(label);
  const fields = Array.from(scope.querySelectorAll("input, select, textarea")).filter(isCheckable).map((candidate) => ({ candidate, name: fold(fieldName(candidate)) }));
  // The exact label first; else a label that adds a unit or hint after it ("Số lượng (kg)").
  const field = (fields.find(({ name }) => name === wanted) ?? fields.find(({ name }) => name.startsWith(`${wanted} `)))?.candidate;
  if (!field) return false;
  const shown = shownElement(field);
  if (shown.closest("[hidden]") || document.activeElement === field || document.activeElement === shown) return false;
  shown.scrollIntoView?.({ block: "center" });
  shown.focus({ preventScroll: true });
  return true;
}
