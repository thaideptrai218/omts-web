"use client";
import owner from "@/features/api-workspace/owner-overview.module.css";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { FinanceHomeHeader } from "./finance-home-header";
import { FinanceKpiTiles } from "./finance-kpi-tiles";
import { FinanceTodoPanel } from "./finance-todo-panel";
import { FinanceTopDebts } from "./finance-top-debts";
import { moneyBlocks } from "./home-blocks";
import { CUSTOMER_LIST_HREF, SUPPLIER_LIST_HREF } from "./money-today-model";
import { useMoneyReads } from "./use-money-reads";
import local from "./finance-home.module.css";

/**
 * Màn Tổng quan của Kế toán: tiêu đề với nút đi nhanh vào Sổ quỹ, bốn số chính, rồi "Cần xử lý" (rộng, bên trái)
 * và hai bảng khách nợ / nhà cung cấp cần trả. Mỗi phần chỉ có khi tài khoản được xem dữ liệu của nó (`moneyBlocks`).
 */
export function FinanceHome() {
  const { identity, permissions } = useApiWorkspace();
  const grants = permissions.functionPermissions;
  const reads = useMoneyReads(moneyBlocks(identity, grants));
  const createVoucher = !!reads.cash && grants.some((item) => item.functionCode === "CASH_BOOK" && item.action === "Create");
  const hasTodo = !!reads.awaiting || !!reads.payroll;
  return (
    <section className={owner.page} aria-labelledby="finance-home-title">
      <FinanceHomeHeader cashBook={!!reads.cash} createVoucher={createVoucher} />
      <FinanceKpiTiles reads={reads} />
      {(hasTodo || reads.customers || reads.suppliers) && (
        <div className={hasTodo ? local.layout : `${local.layout} ${local.noTodo}`}>
          {hasTodo && <div className={local.todoArea}><FinanceTodoPanel awaiting={reads.awaiting} payroll={reads.payroll} /></div>}
          {reads.customers && <FinanceTopDebts title="Khách nợ nhiều nhất" party="Khách hàng" unit="khách còn nợ" empty="Không có khách nào còn nợ." remote={reads.customers} listHref={CUSTOMER_LIST_HREF} />}
          {reads.suppliers && <FinanceTopDebts title="Nhà cung cấp cần trả" party="Nhà cung cấp" unit="nhà cung cấp" empty="Không còn khoản nào phải trả nhà cung cấp." remote={reads.suppliers} listHref={SUPPLIER_LIST_HREF} />}
        </div>
      )}
    </section>
  );
}
