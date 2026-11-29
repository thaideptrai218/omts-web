"use client";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useSettingsSections } from "@/components/layout/settings-sections-context";
import { settingsItemForPath, settingsItemKey } from "./settings-hub-filter";
import { SettingsFilterSlotContext } from "@/components/ui/management-screen/settings-filter-slot-context";
import { ScreenGuide } from "@/components/ui/screen-guide";
import { SettingsFrame } from "./settings-frame";
import styles from "./settings-page.module.css";

/**
 * Every page the gear menu can open (e.g. Hồ sơ hợp tác xã, Nhật ký thao tác) is shown inside the same frame as the
 * Thiết lập hub, with its own entry selected. The sidebar lists exactly the permitted gear items, so nothing the viewer
 * may not use appears. A list screen inside it shows its filters in the
 * sidebar's place on request (SettingsFilterSlotContext). Any other page (and `/settings` itself, which draws its own content) is returned untouched.
 */
export function SettingsRouteFrame({ children }: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname(), sections = useSettingsSections();
  const active = settingsItemForPath(sections, pathname);
  return active ? <Frame activeKey={settingsItemKey(active)}>{children}</Frame> : <>{children}</>;
}

function Frame({ activeKey, children }: Readonly<{ activeKey: string; children: ReactNode }>) {
  const sections = useSettingsSections(), router = useRouter();
  const [column, setColumn] = useState<HTMLDivElement | null>(null), [filtering, setFiltering] = useState(false);
  const filterSlot = useMemo(() => ({ column, setFiltering }), [column]);
  return <SettingsFrame
    title={<Link href="/settings" className={styles.title}>Cài đặt</Link>}
    picker={<select className={styles.picker} aria-label="Chọn thiết lập" value={activeKey} onChange={(event) => {
      const target = sections.flatMap((section) => section.items).find((item) => settingsItemKey(item) === event.target.value);
      if (target) router.push(target.href);
    }}>
      {sections.map((section) => <optgroup key={section.label} label={section.label}>
        {section.items.map((item) => <option key={settingsItemKey(item)} value={settingsItemKey(item)}>{item.label}</option>)}
      </optgroup>)}
    </select>}
    list={sections.map((section) => <div key={section.label} className={styles.group}>
      <h2 className={styles.groupLabel}>{section.label}</h2>
      <ul>{section.items.map((item) => <li key={settingsItemKey(item)}>
        <Link href={item.href} title={item.label} aria-current={settingsItemKey(item) === activeKey ? "page" : undefined}><InterfaceIcon name={item.icon} /><span>{item.label}</span></Link>
      </li>)}</ul>
    </div>)}
    filtering={filtering}
    filterSlotRef={setColumn}
    guide={<ScreenGuide id="settings-frame" steps={[
      { title: "Chọn mục bên trái", text: "Bấm một mục là mở thẳng trang của nó. Khi đang mở bộ lọc, đóng bộ lọc để thấy lại danh sách.", target: "[data-guide=\"settings-list\"]" },
      { title: "Sửa ở bên phải", text: "Nội dung của mục hiện ở khung này, bạn chỉnh và lưu tại đó.", target: "[data-guide=\"settings-content\"]" },
      { title: "Thu gọn khi cần chỗ rộng", text: "Bấm Thu gọn để danh sách chỉ còn biểu tượng, nội dung có thêm chỗ.", target: "[data-guide=\"settings-collapse\"]" },
    ]} />}
  >
    <section data-guide="settings-content" className={`${styles.card} ${styles.routeContent}`}>
      <SettingsFilterSlotContext.Provider value={filterSlot}>{children}</SettingsFilterSlotContext.Provider>
    </section>
  </SettingsFrame>;
}
