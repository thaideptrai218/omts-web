import type { SettingsSection } from "@/components/layout/header-menu";
import type { InterfaceIconName } from "@/components/ui/interface-icon";
import { foldVietnamese } from "@/shared/presentation/fold-text";
import type { MenuGroup } from "./workspace-menu";

/** One result of "Tìm chức năng". `hint` says what to do there when the function needs a step first. */
export type QuickEntry = Readonly<{ label: string; href: string; group: string; icon: InterfaceIconName; hint?: string; keywords: string }>;

type Shortcut = Readonly<{ label: string; /** Offered only when the account already has this destination in its menu. */ href: string; hint: string; keywords: string }>;

/** Tasks that are not a menu entry of their own: they happen inside a record, so the result opens the list to start from and says the next step. */
const SHORTCUTS: readonly Shortcut[] = [
  { label: "Cân tại cảng", href: "/farming/harvest-lots", hint: "Mở lô thu hoạch đang chờ cân, rồi vào tab cân", keywords: "can lo ban tai cang phieu can" },
  { label: "Thả giống", href: "/farming/nursery", hint: "Chọn đợt ươm đang chờ thả, bấm Thả giống", keywords: "tha giong chu ky nuoi" },
  { label: "Hoàn tất ươm", href: "/farming/nursery", hint: "Mở đợt đang ươm, bấm Hoàn tất ươm", keywords: "ket thuc uom" },
  { label: "Đo nhanh chất lượng nước", href: "/workspace/zones", hint: "Mở vùng nuôi, tab Quan trắc nước, bấm Đo nhanh", keywords: "do nuoc ph do man nhiet do" },
  { label: "Điểm danh bù, chấm công", href: "/work/attendance-sheet", hint: "Bấm vào ô ngày của nhân viên", keywords: "cham cong diem danh ra ve vao lam quen" },
  { label: "Thu nợ khách hàng", href: "/workspace/customers", hint: "Mở hồ sơ khách, tab Nợ cần thu", keywords: "thu tien cong no khach" },
  { label: "Trả tiền nhà cung cấp", href: "/workspace/suppliers", hint: "Mở hồ sơ nhà cung cấp, phần công nợ", keywords: "thanh toan cong no ncc" },
  { label: "Ghi chi phí (tiền tàu, chi khác)", href: "/operations/cash-book", hint: "Lập phiếu chi và chọn loại chi", keywords: "phieu chi tien tau chi phi phu" },
  { label: "Lãi lỗ trong ngày", href: "/operations/end-of-day-report", hint: "Báo cáo Cuối ngày, mục Tổng hợp", keywords: "doanh thu loi nhuan tong ket cuoi ngay" },
];

/** Everything the account can reach: the menu, the cash book, the settings and the shortcuts whose destination it has. */
export function buildQuickEntries(groups: readonly MenuGroup[], settings: readonly SettingsSection[], cashBook: boolean): QuickEntry[] {
  const menu: QuickEntry[] = [
    { label: "Tổng quan", href: "/dashboard", group: "Trang chính", icon: "dashboard", keywords: "" },
    ...groups.flatMap(group => group.sections.flatMap(section => section.links.map(link => ({ ...link, group: group.label, keywords: section.title ?? "" })))),
    ...(cashBook ? [{ label: "Sổ quỹ", href: "/operations/cash-book", group: "Sổ quỹ", icon: "payment" as const, keywords: "thu chi quy tien mat ngan hang" }] : []),
  ];
  const reachable = new Map(menu.map(entry => [entry.href, entry]));
  const shortcuts = SHORTCUTS.flatMap(item => { const target = reachable.get(item.href); return target ? [{ ...item, group: target.group, icon: target.icon }] : []; });
  const configured = settings.flatMap(section => section.items.map(item => ({ label: item.label, href: item.href, group: `Cài đặt · ${section.label}`, icon: item.icon, keywords: (item.keywords ?? []).join(" ") })));
  return [...menu, ...shortcuts, ...configured];
}

/** Entries holding every typed word (without regard to accents); a hit in the name comes first. */
export function searchQuickEntries(entries: readonly QuickEntry[], query: string, limit = 12): QuickEntry[] {
  const words = foldVietnamese(query).split(/\s+/).filter(Boolean);
  if (!words.length) return entries.slice(0, limit);
  return entries
    .map(entry => {
      const name = foldVietnamese(entry.label), all = `${name} ${foldVietnamese(`${entry.group} ${entry.keywords} ${entry.hint ?? ""}`)}`;
      return { entry, score: !words.every(word => all.includes(word)) ? -1 : words.every(word => name.includes(word)) ? 2 : 1 };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(item => item.entry);
}
