"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { searchQuickEntries, type QuickEntry } from "./quick-search-model";
import styles from "./quick-search.module.css";

/** "Tìm chức năng" beside the cooperative name (Ctrl/⌘ + K): type a function or a task, Enter opens it. */
export function QuickSearch({ entries }: { entries: readonly QuickEntry[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // The results exist only while the dialog is open, so the closed dialog adds no second copy of the menu links to the page.
  const [shown, setShown] = useState(false), [query, setQuery] = useState(""), [active, setActive] = useState(0);
  const results = shown ? searchQuickEntries(entries, query) : [];

  function open() {
    if (dialog.current?.open) return;
    setQuery(""); setActive(0); setShown(true);
    dialog.current?.showModal();
  }
  const close = () => dialog.current?.close();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); open(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <>
    <button type="button" className={styles.trigger} onClick={open} aria-keyshortcuts="Control+K">
      <InterfaceIcon name="search" /><span>Tìm chức năng</span><kbd>Ctrl K</kbd>
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-label="Tìm chức năng" onClose={() => setShown(false)} onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className={styles.box}>
        <div className={styles.field}><InterfaceIcon name="search" />
          <input type="search" autoFocus aria-label="Nhập chức năng cần tìm" placeholder="Ví dụ: cân tại cảng, thu nợ, ngưỡng nước" value={query}
            onChange={event => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={event => {
              if (event.key === "ArrowDown") { event.preventDefault(); setActive(index => Math.min(index + 1, results.length - 1)); }
              if (event.key === "ArrowUp") { event.preventDefault(); setActive(index => Math.max(index - 1, 0)); }
              if (event.key === "Enter") { event.preventDefault(); list.current?.querySelectorAll("a")[active]?.click(); }
            }} />
        </div>
        {results.length ? <ul ref={list} className={styles.list}>{results.map((entry, index) => <li key={`${entry.href}-${entry.label}`}>
          <Link href={entry.href} data-active={index === active || undefined} onMouseEnter={() => setActive(index)} onClick={close}>
            <InterfaceIcon name={entry.icon} />
            <span><strong>{entry.label}</strong>{entry.hint && <small>{entry.hint}</small>}</span>
            <em>{entry.group}</em>
          </Link>
        </li>)}</ul> : shown && <p className={styles.empty} role="status">Không tìm thấy chức năng phù hợp.</p>}
      </div>
    </dialog>
  </>;
}
