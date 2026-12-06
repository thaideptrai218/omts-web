"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const never = () => () => {};

/** `:modal` is true only for a dialog opened with showModal(); an engine without the selector has no modal to follow. */
function isModal(dialog: Element) {
  try { return dialog.matches(":modal"); } catch { return false; }
}

/** The node the toasts are rendered into; it takes no box of its own. Null while rendering on the server. */
function createHost() {
  if (typeof document === "undefined") return null;
  const host = document.createElement("div");
  host.style.display = "contents";
  return host;
}

/**
 * Where the toasts live. A modal <dialog> makes everything outside its own subtree inert, so a toast left on the page
 * can neither be clicked nor hovered, even when it is painted above the dialog: the press goes to the backdrop and may
 * close the dialog. The toasts are therefore rendered into a host element that is moved into the newest open modal
 * dialog, and back to the body when none is open. Moving the node (not the React portal target) keeps each toast and
 * its countdown alive.
 *
 * `host` is the portal target (null while rendering on the server); `placement` changes after each move.
 */
export function useToastLayer() {
  const [element] = useState(createHost);
  const client = useSyncExternalStore(never, () => true, () => false);
  const [placement, setPlacement] = useState(0);
  // Open modal dialogs, oldest first: the top layer follows the order of opening, not the order in the document.
  const modals = useRef<Element[]>([]);

  useEffect(() => {
    if (!element) return;
    const dialogs = document.getElementsByTagName("dialog");

    function place() {
      const open = Array.from(dialogs).filter((dialog) => dialog.open && isModal(dialog));
      const kept = modals.current.filter((dialog) => open.includes(dialog as HTMLDialogElement));
      modals.current = [...kept, ...open.filter((dialog) => !kept.includes(dialog))];
      const target = modals.current.at(-1) ?? document.body;
      if (element!.parentNode === target) return;
      target.appendChild(element!);
      setPlacement((count) => count + 1);
    }

    place();
    const observer = new MutationObserver(place);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return () => {
      observer.disconnect();
      element.remove();
    };
  }, [element]);

  return { host: client ? element : null, placement };
}
