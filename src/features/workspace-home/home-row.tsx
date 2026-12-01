"use client";
import type { ReactNode } from "react";
import { InterfaceIcon, type InterfaceIconName } from "@/components/ui/interface-icon";
import { ErrorNotice } from "@/features/operations/ui";
import local from "./finance-home.module.css";
import field from "./field-home.module.css";

type Props = Readonly<{
  icon: InterfaceIconName; title: ReactNode; titleText?: string; badge?: ReactNode; detail: ReactNode;
  /** Slot 1: the step to take. Slot 2: the other thing to do. An empty slot keeps its place, so the buttons of every row line up. */
  primary?: ReactNode; secondary?: ReactNode; error?: string; label?: string;
  /** Dialogs of the row (a confirmation); kept out of the slots so they never take a place in the grid. */
  dialogs?: ReactNode;
  /** One slot instead of two, for the narrow side column. */
  single?: boolean;
}>;

/**
 * Một dòng của màn Tổng quan Quản lý vùng (Cần xử lý, Kế hoạch hôm nay, đợt ươm, kế hoạch thu hoạch): biểu tượng, tiêu đề và dòng phụ cắt bằng dấu ba chấm,
 * rồi hai ô nút cố định rộng bằng nhau (ô 1 việc chính, ô 2 việc phụ). Ô trống vẫn giữ chỗ để các nút luôn thẳng cột; màn hẹp thì hai ô xuống dưới chữ, mỗi ô nửa chiều rộng.
 */
export function HomeActionRow({ icon, title, titleText, badge, detail, primary, secondary, error, label, dialogs, single }: Props) {
  return (
    <li className={`${local.todo} ${field.row}`} aria-label={label}>
      <span className={local.todoIcon} aria-hidden="true"><InterfaceIcon name={icon} /></span>
      <div className={`${local.todoMain} ${field.text}`}>
        <div className={field.titleLine}><strong title={titleText}>{title}</strong>{badge}</div>
        <small>{detail}</small>
        {dialogs}
      </div>
      <div data-slots="" className={single ? `${field.slots} ${field.single}` : field.slots}>{primary ?? <span aria-hidden="true" />}{single ? null : secondary ?? <span aria-hidden="true" />}</div>
      {error && <div className={field.rowError}><ErrorNotice error={error} /></div>}
    </li>
  );
}

/** Class of the button of a slot (the same height, border, radius and font in both slots), and the same with the danger tone for cancelling. */
export const slotClass = field.slot;
export const dangerSlotClass = `${field.slot} ${field.danger}`;
