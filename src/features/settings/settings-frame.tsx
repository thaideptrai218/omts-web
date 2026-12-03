"use client";
import { useEffect, useRef, useSyncExternalStore, type ReactNode, type Ref, type RefObject } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import styles from "./settings-page.module.css";

const COLLAPSED_KEY = "omts.settings-sidebar.collapsed";
const CHANGED = "omts-settings-sidebar-changed";
/** The choice is kept in this browser; storage that throws (private window) simply leaves the sidebar open. */
function isCollapsed() { try { return window.localStorage.getItem(COLLAPSED_KEY) === "1"; } catch { return false; } }
function setCollapsed(value: boolean) {
  try { window.localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0"); } catch { /* not remembered */ }
  window.dispatchEvent(new Event(CHANGED));
}
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange); window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(CHANGED, onChange); window.removeEventListener("storage", onChange); };
}

/**
 * Keeps `--settings-top` on the frame equal to the real height of the app header above the page, so the fixed sidebar
 * starts exactly under it whatever the header wraps to. The CSS default is used until measured (and in tests).
 */
function useAppHeaderHeight(frame: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const header = document.getElementById("workspace-main")?.previousElementSibling;
    const target = frame.current;
    if (!target || !(header instanceof HTMLElement) || header.tagName !== "HEADER") return;
    const apply = () => target.style.setProperty("--settings-top", `${Math.ceil(header.getBoundingClientRect().height)}px`);
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    observer.observe(header);
    return () => observer.disconnect();
  }, [frame]);
}

/**
 * Keeps the item of the page being read in view: when another item becomes current, the sidebar (only the sidebar) scrolls it to the middle
 * if it is outside. It acts once per item, so scrolling the list by hand afterwards is left alone.
 */
function useRevealCurrentItem(sidebar: RefObject<HTMLElement | null>) {
  const shown = useRef<Element>(null);
  useEffect(() => {
    const nav = sidebar.current, current = nav?.querySelector("[aria-current]:not([aria-current='false'])");
    if (!nav || !current || current === shown.current) return;
    shown.current = current;
    const box = nav.getBoundingClientRect(), item = current.getBoundingClientRect();
    if ((item.top < box.top || item.bottom > box.bottom) && typeof nav.scrollBy === "function") nav.scrollBy({ top: item.top - box.top - (box.height - item.height) / 2 });
  });
}

type SettingsFrameProps = Readonly<{
  /** The "Cài đặt" title: a heading on the hub, a link back to it on every other page. */
  title: ReactNode;
  /** Search box beside the title (hub only). */
  search?: ReactNode;
  /** Phones: one select replaces the list. */
  picker?: ReactNode;
  /** The grouped list inside the sidebar. When absent the children are shown alone (empty states). */
  list?: ReactNode;
  /** A list screen's filter panel takes the list's place while open. */
  filtering?: boolean;
  /** Receives the element a list screen renders its filter panel into. */
  filterSlotRef?: Ref<HTMLDivElement>;
  guide?: ReactNode;
  children: ReactNode;
}>;

/**
 * One layout for the Cài đặt hub and every gear page: title row (sticky under the app header), a left list that is as
 * tall as the window below it and scrolls inside, and the page on the right. The collapse choice is shared.
 */
export function SettingsFrame({ title, search, picker, list, filtering = false, filterSlotRef, guide, children }: SettingsFrameProps) {
  const root = useRef<HTMLDivElement>(null);
  useAppHeaderHeight(root);
  const sidebar = useRef<HTMLElement>(null);
  useRevealCurrentItem(sidebar);
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);
  return <div ref={root} className={styles.page} data-settings-frame>
    <header className={styles.top}>{title}{search}</header>
    {list
      ? <div className={collapsed && !filtering ? `${styles.layout} ${styles.layoutCollapsed}` : styles.layout}>
        {picker}
        <nav ref={sidebar} className={styles.sidebar} hidden={filtering} aria-label="Nhóm thiết lập" data-guide="settings-list">
          <button type="button" data-guide="settings-collapse" className={styles.collapse} aria-pressed={collapsed} aria-label={collapsed ? "Mở rộng danh sách cài đặt" : "Thu gọn danh sách cài đặt"} title={collapsed ? "Mở rộng" : "Thu gọn"} onClick={() => setCollapsed(!collapsed)}>
            <InterfaceIcon name="menu" /><span>{collapsed ? "Mở rộng" : "Thu gọn"}</span>
          </button>
          {list}
        </nav>
        {/* Filled by the open list screen's filter panel; takes no room while empty. */}
        {filterSlotRef && <div ref={filterSlotRef} className={styles.filterSlot} />}
        {children}
      </div>
      : children}
    {guide}
  </div>;
}
