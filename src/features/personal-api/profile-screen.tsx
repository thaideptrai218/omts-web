"use client";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon, type InterfaceIconName } from "@/components/ui/interface-icon";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { DevicesPanel } from "@/features/device-sessions-api/devices-panel";
import { SettingsFrame } from "@/features/settings/settings-frame";
import frameStyles from "@/features/settings/settings-page.module.css";
import { createPersonalRepository } from "./repository";
import { NotificationApiDialog } from "./notification-dialog";
import { PasswordPanel } from "./password-panel";
import { PersonalApiEditor } from "./profile-editor";

// The editor lives in its own module; keep exporting it from here for existing importers.
export { PersonalApiEditor };

export type AccountTab = "profile" | "security" | "devices" | "notifications";

const sections: readonly { tab: AccountTab; href: string; label: string; icon: InterfaceIconName }[] = [
  { tab: "profile", href: "/account", label: "Hồ sơ", icon: "user" },
  { tab: "security", href: "/account/security", label: "Đổi mật khẩu", icon: "lock" },
  { tab: "devices", href: "/account/devices", label: "Thiết bị đăng nhập", icon: "security" },
  { tab: "notifications", href: "/account/notifications", label: "Thông báo", icon: "bell" },
];

const tabOfPath = (path: string): AccountTab | undefined => sections.find((section) => section.href === path)?.tab;

/**
 * "Tài khoản của tôi": the Cài đặt frame with its own four entries. Every entry has its own address, but moving between
 * them stays on this screen (the address is changed in place), so a draft in one section survives a visit to another.
 * A section is mounted on its first visit and then kept, hidden.
 */
export function PersonalApiScreen({ initialTab = "profile" }: { initialTab?: AccountTab } = {}) {
  const load = useCallback((signal: AbortSignal) => createPersonalRepository().profile(signal), []);
  const remote = useRemote(load);
  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [visited, setVisited] = useState<ReadonlySet<AccountTab>>(() => new Set([initialTab]));

  // Back and forward move between the sections as well.
  useEffect(() => {
    const follow = () => {
      const next = tabOfPath(window.location.pathname);
      if (next) { setVisited((seen) => new Set(seen).add(next)); setTab(next); }
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);

  function show(next: AccountTab) {
    if (next === tab) return;
    const href = sections.find((section) => section.tab === next)!.href;
    if (window.location.pathname !== href) window.history.pushState(null, "", href);
    setVisited((seen) => new Set(seen).add(next));
    setTab(next);
  }
  const mounted = (section: AccountTab) => visited.has(section) || tab === section;

  return <SettingsFrame
    title={<h1 className={frameStyles.title}>Tài khoản của tôi</h1>}
    picker={<select className={frameStyles.picker} aria-label="Chọn mục tài khoản" value={tab} onChange={(event) => show(event.target.value as AccountTab)}>
      {sections.map((section) => <option key={section.tab} value={section.tab}>{section.label}</option>)}
    </select>}
    list={<div className={frameStyles.group}>
      <ul>{sections.map((section) => <li key={section.tab}>
        <a href={section.href} title={section.label} aria-current={tab === section.tab ? "page" : undefined}
          onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return; event.preventDefault(); show(section.tab); }}>
          <InterfaceIcon name={section.icon} /><span>{section.label}</span>
        </a>
      </li>)}</ul>
    </div>}
  >
    <section className={`${frameStyles.card} ${frameStyles.routeContent}`}>
      <div hidden={tab !== "profile"}>
        {remote.loading && <Skeleton />}
        <ErrorNotice error={remote.error} />
        {!remote.loading && !remote.data && <Button className="mt-4 w-auto" onClick={remote.reload}>Tải lại hồ sơ</Button>}
        {remote.data && <PersonalApiEditor initial={remote.data} />}
      </div>
      {mounted("security") && <div hidden={tab !== "security"}><PasswordPanel /></div>}
      {mounted("devices") && <div hidden={tab !== "devices"}><DevicesPanel /></div>}
      {mounted("notifications") && <div hidden={tab !== "notifications"}><NotificationApiDialog inline onClose={() => show("profile")} /></div>}
    </section>
  </SettingsFrame>;
}
