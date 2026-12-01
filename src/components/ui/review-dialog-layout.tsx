"use client";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { InterfaceIcon } from "./interface-icon";
import { DetailPaneTarget } from "./management-screen/detail-pane";
import { TimeRangeMenu } from "./management-screen/time-range-menu";
import type { TimeRangeValue } from "./management-screen/time-range-model";
import styles from "./review-dialog-layout.module.css";

/** The class names of the lines inside a card (cardTop, cardLine, cardMuted, cardDescription, cardBottom), for the screens that fill it. */
export const reviewStyles = styles;
export type ReviewTab = { key: string; label: string; count?: number };
export type ReviewCard = { id: string; content: ReactNode };

type Props = {
  title: string;
  onClose(): void;
  /** Status groups with the number of items each holds when it is known. */
  tabs: readonly ReviewTab[];
  tab: string;
  onTab(key: string): void;
  search: { label: string; placeholder: string; value: string; onChange(value: string): void };
  time: TimeRangeValue;
  onTime(value: TimeRangeValue): void;
  listLabel: string;
  cards: readonly ReviewCard[];
  /** Loading, error or empty message shown in place of the cards. */
  listState?: ReactNode;
  /** A note under the cards (the list was cut short). */
  listNote?: ReactNode;
  /** Errors above the panes. */
  notice?: ReactNode;
  /** The card the user (or a link) chose. Without one the first card is shown on a wide screen and the list on a narrow one. */
  selectedId?: string;
  onSelect(id: string | undefined): void;
  /** The detail of the selected card; build it with `ReviewDetailFrame`. */
  renderDetail(id: string): ReactNode;
  /** Left of "Xong" in the footer of the dialog. */
  footerStart?: ReactNode;
  /** The dialogs of the actions, rendered inside the dialog. */
  children?: ReactNode;
};

/**
 * The frame the review dialogs share: a toolbar (status tabs with counts, customer search, time filter), a list of compact cards of about 360px that scrolls on its own,
 * and the detail of the selected card filling the rest. Nothing scrolls sideways; under 900px the list and the detail take turns, the detail with a link back.
 * The up and down keys move the selection inside the list.
 */
export function ReviewDialogLayout({ title, onClose, tabs, tab, onTab, search, time, onTime, listLabel, cards, listState, listNote, notice, selectedId, onSelect, renderDetail, footerStart, children }: Props) {
  const panelId = useId(), list = useRef<HTMLUListElement>(null);
  const chosen = cards.find((card) => card.id === selectedId), current = chosen ?? cards[0];

  function move(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!cards.length) return;
    const index = Math.max(0, cards.findIndex((card) => card.id === current?.id));
    const next = Math.min(cards.length - 1, Math.max(0, index + (event.key === "ArrowDown" ? 1 : -1)));
    onSelect(cards[next].id);
    list.current?.querySelectorAll<HTMLElement>("button")[next]?.focus();
  }

  return <Dialog open size="xl" title={title} onOpenChange={(next) => { if (!next) onClose(); }}>
    {/* The cards open inside this dialog, not in the detail pane of the screen behind it. */}
    <DetailPaneTarget.Provider value={null}>
      <div className={styles.root}>
        <div className={styles.toolbar}>
          <div className={styles.tabs} role="tablist" aria-label="Trạng thái">{tabs.map((item) =>
            <button key={item.key} type="button" role="tab" id={`${panelId}-${item.key}`} aria-selected={item.key === tab} aria-controls={panelId} className={styles.tab} onClick={() => onTab(item.key)}>
              {item.label}{item.count !== undefined && <span className={styles.count}>{item.count}</span>}</button>)}</div>
          <div className={styles.tools}>
            <label className={styles.search}><InterfaceIcon name="search" className="size-4" />
              <input type="search" aria-label={search.label} placeholder={search.placeholder} maxLength={100} value={search.value} onChange={(event) => search.onChange(event.target.value)} /></label>
            <div className={styles.time}><TimeRangeMenu label="Thời gian" value={time} onChange={onTime} /></div>
          </div>
        </div>
        {notice}
        <div id={panelId} role="tabpanel" aria-labelledby={`${panelId}-${tab}`} className={styles.body} data-view={chosen ? "detail" : "list"}>
          <section className={styles.listPane} aria-label={listLabel}>
            {listState ?? <ul ref={list} className={styles.cards} aria-label={listLabel} onKeyDown={move}>{cards.map((card) =>
              <li key={card.id}><button type="button" className={styles.card} aria-current={card.id === current?.id ? "true" : undefined} onClick={() => onSelect(card.id)}>{card.content}</button></li>)}</ul>}
            {listNote && <p className={styles.note}>{listNote}</p>}
          </section>
          <div className={styles.detailPane}>
            <button type="button" className={styles.back} onClick={() => onSelect(undefined)}>← Quay lại danh sách</button>
            {current ? <div key={current.id} className={styles.frame}>{renderDetail(current.id)}</div> : <div className={styles.empty}>Chọn một mục ở danh sách để xem chi tiết.</div>}
          </div>
        </div>
      </div>
      <div className={styles.footer}>{footerStart ?? <div />}<Button className="w-auto" onClick={onClose}>Xong</Button></div>
      {children}
    </DetailPaneTarget.Provider>
  </Dialog>;
}

/** The detail of one card: a sticky header with the code and the status, the body that scrolls, and a sticky footer with the actions the status allows (`footerStart` secondary, `footerEnd` primary). */
export function ReviewDetailFrame({ label, title, aside, children, footerStart, footerEnd }: { label: string; title: ReactNode; aside?: ReactNode; children: ReactNode; footerStart?: ReactNode; footerEnd?: ReactNode }) {
  return <section className={styles.frame} aria-label={label}>
    <header className={styles.frameHead}><h3>{title}</h3>{aside}</header>
    <div className={styles.frameBody}>{children}</div>
    {(footerStart || footerEnd) && <footer className={styles.frameFoot}><div className={styles.footGroup}>{footerStart}</div><div className={styles.footGroup}>{footerEnd}</div></footer>}
  </section>;
}
