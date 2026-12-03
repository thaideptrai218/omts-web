import type { FunctionPermission } from "@/features/access/domain/function-permission";
import type { InterfaceIconName } from "@/components/ui/interface-icon";
import { SEED_LOTS_PATH, kindText } from "@/features/input-items/stock-kind";
import { operationAllowed, operationModules, type OperationArea } from "@/features/operations/permissions";
import { canReadProducts } from "@/features/products/product-permissions";
import { scheduleAllowed } from "@/features/work-schedule/schedule-model";
import { resources, type ResourceKey } from "./resources";

/** One destination of the top menu. */
export type MenuLink = Readonly<{ href: string; label: string; icon: InterfaceIconName }>;
/** A titled column of a group; a group made of a single untitled section is a plain list. */
export type MenuSection = Readonly<{ title?: string; links: readonly MenuLink[] }>;
export type MenuGroup = Readonly<{ label: string; sections: readonly MenuSection[] }>;

export const PLAN_GROUP = "Kế hoạch", FARMING_GROUP = "Nuôi trồng", GOODS_GROUP = "Hàng hóa", TRADE_GROUP = "Giao dịch", PARTNER_GROUP = "Đối tác", STAFF_GROUP = "Nhân viên", CASH_GROUP = "Sổ quỹ", REPORT_GROUP = "Báo cáo";
/** The groups in the Owner's order; a role may bring some of them to the front (`orderGroups`). The cash book is placed by the caller. */
export const menuGroupLabels = [PLAN_GROUP, FARMING_GROUP, GOODS_GROUP, TRADE_GROUP, PARTNER_GROUP, STAFF_GROUP, REPORT_GROUP] as const;

const resourceIcons: Partial<Record<ResourceKey, InterfaceIconName>> = { zones: "zone", rafts: "raft", employees: "employee", suppliers: "supplier", customers: "users" };
const operationIcons: Partial<Record<OperationArea, InterfaceIconName>> = {
  water: "water", "job-types": "work", payroll: "payment", workforce: "attendance", "my-work": "work", "sales-products": "product", "sales-invoice-list": "receipt", "sales-returns": "receipt",
  "quality-claims": "request", "claim-reports": "request", "purchase-requests": "request", "lot-tracing": "search", "harvest-yield": "waves", "labor-costs": "raft", "sales-report": "dashboard",
  "price-trend-report": "grid", "after-sales-report": "list", "end-of-day-report": "calendar", "product-report": "product", "customer-report": "users", "supplier-report": "supplier", "financial-report": "payment",
};

export type MenuInput = Readonly<{
  identity: { subjectType: string };
  grants: readonly FunctionPermission[];
  /** The resource screens the account may open (`resourceAllowed`), in the order of `resourceKeys`. */
  resourceKeys: readonly ResourceKey[];
  /** An accounting-only account: the farming entries stay out of its menu. */
  financeWorkspace: boolean;
  /** Whether the account holds the function with the action (the Owner holds everything). */
  holds(fn: string, action: string): boolean;
}>;

/**
 * The groups of the top menu for one account, in the Owner's order, each holding only the entries the account may open (the permission gates are the ones the screens use).
 * Empty columns and empty groups are dropped, so a role never sees a hollow dropdown. The cash book is not here: it is a single entry the shell places by role.
 */
export function buildMenuGroups({ identity, grants, resourceKeys, financeWorkspace, holds }: MenuInput): MenuGroup[] {
  const trader = identity.subjectType === "Trader";
  const allowed = (area: OperationArea, action = "View") => operationAllowed(area, identity, grants, action);
  const operation = (area: OperationArea, label?: string): MenuLink[] => {
    const entry = operationModules.find((module) => module.key === area);
    return entry && allowed(area) ? [{ href: `/operations/${area}`, label: label ?? entry.title, icon: operationIcons[area] ?? "list" }] : [];
  };
  const resource = (key: ResourceKey): MenuLink[] => resourceKeys.includes(key) ? [{ href: `/workspace/${key}`, label: resources[key].title, icon: resourceIcons[key] ?? "list" }] : [];
  const when = (condition: boolean, link: MenuLink): MenuLink[] => condition ? [link] : [];
  const section = (title: string | undefined, ...links: MenuLink[][]): MenuSection => ({ title, links: links.flat() });
  const purchasing = allowed("purchase-receipts");

  const groups: MenuGroup[] = [
    { label: PLAN_GROUP, sections: [section(undefined,
      when(scheduleAllowed(identity, grants, "View"), { href: "/work/schedule", label: "Lịch làm việc vùng", icon: "calendar" }),
      // Kế hoạch thu hoạch belongs to the farming side: an accounting-only account does not get it.
      when(!financeWorkspace && holds("HARVEST_PLANS", "View"), { href: "/farming/harvest-plans", label: "Kế hoạch thu hoạch", icon: "calendar" }),
      when(allowed("workforce"), { href: "/work/today", label: "Chấm công hôm nay", icon: "work" }))] },
    // Thu hoạch and Sử dụng vật tư are not menu entries: they open from the cycle and raft screens.
    { label: FARMING_GROUP, sections: financeWorkspace ? [] : [
      section("Cơ sở", resource("zones"), resource("rafts")),
      section("Ươm và thu hoạch", when(allowed("cultivation-cycles"), { href: "/farming/nursery", label: "Ươm giống", icon: "product" }), when(allowed("seeding"), { href: "/farming/seeding", label: "Thả giống", icon: "raft" }), when(allowed("harvest"), { href: "/farming/harvest-lots", label: "Lô thu hoạch", icon: "product" })),
      section("Theo dõi", operation("water", "Chất lượng nước"), when(allowed("cultivation-cycles", "LogsView"), { href: "/farming/logs", label: "Nhật ký", icon: "document" })),
    ] },
    { label: GOODS_GROUP, sections: [
      section("Sản phẩm",
        // A trader keeps the plain product list; everyone else opens the catalogue.
        trader ? operation("sales-products") : when(canReadProducts(identity, grants), { href: "/sales/products", label: "Sản phẩm", icon: "product" }),
        when(holds("PRODUCT_DISPOSALS", "View"), { href: "/sales/disposals", label: "Xuất hủy hàu", icon: "trash" })),
      section("Giống",
        when(resourceKeys.includes("input-items"), { href: kindText.Seed.itemsPath, label: kindText.Seed.catalogue, icon: "product" }),
        // Lô giống follows its catalogue and stays out of the accounting-only menu.
        when(!financeWorkspace && allowed("seed-lots"), { href: SEED_LOTS_PATH, label: "Lô giống", icon: "product" })),
      section("Vật tư",
        when(resourceKeys.includes("input-items"), { href: kindText.Supply.itemsPath, label: kindText.Supply.catalogue, icon: "material" }),
        when(holds("INPUT_ISSUES", "View"), { href: "/inputs/uses", label: "Xuất dùng", icon: "work" }),
        when(holds("INPUT_DISPOSALS", "View"), { href: "/inputs/disposals", label: "Xuất hủy", icon: "trash" })),
    ] },
    { label: TRADE_GROUP, sections: [
      section("Bán hàng",
        when(holds("SALES_ORDERS", "View"), { href: "/sales/orders", label: "Đặt hàng", icon: "request" }),
        operation("sales-invoice-list"),
        // The cooperative answers purchase requests in the dialog of the Đặt hàng screen; only a trader keeps the entry "Đơn mua của tôi".
        trader ? operation("purchase-requests") : []),
      section("Mua hàng", when(purchasing, { href: kindText.Seed.receiptsPath, label: kindText.Seed.receipt, icon: "receipt" }), when(purchasing, { href: kindText.Supply.receiptsPath, label: kindText.Supply.receipt, icon: "receipt" }),
        when(purchasing, { href: kindText.Seed.returnsPath, label: kindText.Seed.receiptReturn, icon: "upload" }), when(purchasing, { href: kindText.Supply.returnsPath, label: kindText.Supply.receiptReturn, icon: "upload" })),
    ] },
    // Thanh toán của khách is not an entry: it is made from the customer record. Supplier payments likewise live in the supplier record.
    { label: PARTNER_GROUP, sections: [section(undefined, resource("customers"), resource("suppliers"), operation("claim-reports"))] },
    { label: STAFF_GROUP, sections: [
      // Chấm công is the attendance sheet, a page of its own (full width); Phân công keeps the day board and the internal staff.
      section("Nhân viên", resource("employees"), when(holds("ATTENDANCE", "View"), { href: "/work/attendance-sheet", label: "Chấm công", icon: "attendance" }), operation("workforce"), operation("my-work")),
      section("Tiền lương", operation("payroll"), operation("job-types")),
    ] },
    // Reports in columns by what they are about, the KiotViet order kept inside each.
    { label: REPORT_GROUP, sections: [
      section("Tổng hợp", operation("end-of-day-report"), operation("financial-report")),
      section("Bán hàng", operation("sales-report"), operation("product-report"), operation("price-trend-report"), operation("after-sales-report")),
      section("Đối tác", operation("customer-report"), operation("supplier-report")),
      section("Nuôi trồng và nhân công", financeWorkspace ? [] : [...operation("lot-tracing"), ...operation("harvest-yield")], operation("labor-costs")),
    ] },
  ];
  return groups
    .map((group) => ({ ...group, sections: group.sections.filter((entry) => entry.links.length) }))
    .filter((group) => group.sections.length);
}
