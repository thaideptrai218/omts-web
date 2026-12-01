"use client";
import Link from "next/link";
import styles from "@/features/api-workspace/owner-overview.module.css";
import { buttonClassName } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { businessToday } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { CASH_BOOK_HREF } from "./money-today-model";
import local from "./finance-home.module.css";

type Props = Readonly<{ cashBook: boolean; createVoucher: boolean }>;

/**
 * Tiêu đề Tổng quan tài chính: ngày làm việc và các nút đi nhanh vào Sổ quỹ. Sổ quỹ chưa nhận tham số mở sẵn hộp lập phiếu,
 * nên "Lập phiếu thu/chi" mở Sổ quỹ, nơi có nút Phiếu thu/Phiếu chi. Chỉ nút đầu tiên dùng màu chủ đạo.
 */
export function FinanceHomeHeader({ cashBook, createVoucher }: Props) {
  const actions = [
    ...(createVoucher ? [{ label: "Lập phiếu thu", icon: "add" as const }, { label: "Lập phiếu chi", icon: "add" as const }] : []),
    ...(cashBook ? [{ label: "Sổ quỹ", icon: "payment" as const }] : []),
  ];
  return (
    <header className={styles.heading}>
      <div>
        <h1 id="finance-home-title">Tổng quan tài chính</h1>
        <p>Hôm nay <span className={local.today}>{formatVietnameseDate(businessToday())}</span> · tiền quỹ, công nợ và việc cần xử lý.</p>
      </div>
      {actions.length > 0 && (
        <nav className={local.actions} aria-label="Thao tác nhanh">
          {actions.map((action, index) => (
            <Link key={action.label} href={CASH_BOOK_HREF} className={buttonClassName(index === 0 ? "primary" : "secondary", "w-auto")}>
              <InterfaceIcon name={action.icon} className="size-4" />{action.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
