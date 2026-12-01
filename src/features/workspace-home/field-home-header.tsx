"use client";
import Link from "next/link";
import styles from "@/features/api-workspace/owner-overview.module.css";
import { Button, buttonClassName } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { businessToday } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import local from "./finance-home.module.css";

/** The water measurements and the logs have no form that opens from a link, so these two buttons open their screens, where the add button is. */
export const WATER_HREF = "/operations/water";
export const LOGS_HREF = "/farming/logs";
/** More zones than this are named by their number, so the title stays on one line. */
const NAMED_ZONES = 3;

/** "DEMO-01, DEMO-02" or "5 vùng"; empty when the header names no zone yet. */
export function zoneTitle(codes: readonly string[]) {
  const named = codes.filter(Boolean);
  if (!named.length) return "";
  return named.length > NAMED_ZONES ? `${named.length} vùng` : named.join(", ");
}

type Props = Readonly<{ zones: readonly string[]; createPlan: boolean; createWater: boolean; createLog: boolean; onCreatePlan(): void }>;

/** Tiêu đề "Việc trong vùng hôm nay · <vùng>" với ngày làm việc và các nút đi nhanh; nút nào tài khoản không được dùng thì không có, nút đầu tiên còn lại dùng màu chủ đạo. */
export function FieldHomeHeader({ zones, createPlan, createWater, createLog, onCreatePlan }: Props) {
  const place = zoneTitle(zones);
  const links = [...(createWater ? [{ label: "Ghi số đo nước", href: WATER_HREF }] : []), ...(createLog ? [{ label: "Ghi nhật ký", href: LOGS_HREF }] : [])];
  return (
    <header className={styles.heading}>
      <div>
        <h1 id="field-home-title">Việc trong vùng hôm nay{place ? ` · ${place}` : ""}</h1>
        <p>Hôm nay <span className={local.today}>{formatVietnameseDate(businessToday())}</span> · kế hoạch, người làm và việc cần xử lý.</p>
      </div>
      {(createPlan || links.length > 0) && (
        <nav className={local.actions} aria-label="Thao tác nhanh">
          {createPlan && <Button className="w-auto" onClick={onCreatePlan}><InterfaceIcon name="add" className="size-4" />Tạo kế hoạch ngày làm</Button>}
          {links.map((link, index) => (
            <Link key={link.href} href={link.href} className={buttonClassName(index === 0 && !createPlan ? "primary" : "secondary", "w-auto")}>
              <InterfaceIcon name="add" className="size-4" />{link.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
