"use client";
import Link from "next/link";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import { buttonClassName } from "@/components/ui/button";
import { InterfaceIcon, type InterfaceIconName } from "@/components/ui/interface-icon";
import { HomeTodoGroup } from "./home-todo-group";
import { ReportCard } from "@/features/sales-reports/report-parts";
import { formatVndWithSymbol as vnd } from "@/shared/format/vnd";
import { AWAITING_PAYMENTS_HREF, SCHEDULE_HREF, type AwaitingSummary, type PayrollDue } from "./money-today-model";
import local from "./finance-home.module.css";

/** Số dòng tối đa mỗi nhóm; phần còn lại xem ở màn đích. */
const ROWS = 5;

type Todo = Readonly<{ key: string; icon: InterfaceIconName; title: string; detail?: string; amount?: number; href: string; action: string }>;

function TodoRow({ todo }: Readonly<{ todo: Todo }>) {
  return (
    <li className={local.todo}>
      <span className={local.todoIcon} aria-hidden="true"><InterfaceIcon name={todo.icon} /></span>
      <div className={local.todoMain}><strong title={todo.title}>{todo.title}</strong>{todo.detail && <small>{todo.detail}</small>}</div>
      {todo.amount !== undefined && <span className={local.amount}>{vnd(todo.amount)}</span>}
      <Link href={todo.href} className={buttonClassName("secondary", `w-auto ${local.action}`)} aria-label={`${todo.action}: ${todo.title}`}>{todo.action}</Link>
    </li>
  );
}

const awaitingTodos = (data: AwaitingSummary): Todo[] => [
  ...data.groups.slice(0, ROWS).map((group) => ({ key: group.code, icon: "receipt" as const, title: group.name, detail: `${group.code} · ${group.count} khoản`, amount: group.amount, href: group.href, action: "Xác nhận" })),
  ...(data.unlinked ? [{ key: "unlinked", icon: "help" as const, title: `${data.unlinked} khoản chưa gắn với khách nào`, detail: "Cần tìm khách đã chuyển tiền", href: AWAITING_PAYMENTS_HREF, action: "Xem" }] : []),
];
const payrollTodos = (data: PayrollDue): Todo[] => [
  ...data.sheets.slice(0, ROWS).map((sheet) => ({ key: sheet.id, icon: "employee" as const, title: sheet.name, detail: sheet.code, amount: sheet.outstanding, href: sheet.href, action: "Chi lương" })),
  ...(data.hireCount ? [{ key: "hires", icon: "work" as const, title: `${data.hireCount} khoản thuê ngoài chưa trả`, amount: data.hiresOwed, href: SCHEDULE_HREF, action: "Xem" }] : []),
];

type Props = Readonly<{ awaiting?: RemoteView<AwaitingSummary>; payroll?: RemoteView<PayrollDue> }>;

/** "Cần xử lý": khoản khách chuyển chờ xác nhận (theo khách) và lương chờ chi; mỗi dòng có một nút mở đúng chỗ làm việc đó. */
export function FinanceTodoPanel({ awaiting, payroll }: Props) {
  const loaded = (!awaiting || awaiting.data !== undefined) && (!payroll || payroll.data !== undefined);
  const count = (awaiting?.data ? awaiting.data.count : 0) + (payroll?.data ? payroll.data.sheets.length + payroll.data.hireCount : 0);
  const failed = !!awaiting?.error || !!payroll?.error;
  return (
    <ReportCard title="Cần xử lý" actions={loaded && count > 0 ? <span className={local.count}>{count} mục</span> : undefined}>
      {awaiting && <HomeTodoGroup title="Khách chuyển tiền chờ xác nhận" remote={awaiting} items={awaitingTodos} row={(todo) => <TodoRow key={todo.key} todo={todo} />}
        meta={(data) => `${data.count} khoản · ${vnd(data.amount)}`}
        more={(data) => data.groups.length > ROWS ? <p className={local.more}>Còn {data.groups.length - ROWS} khách khác ở màn Chờ xác nhận.</p> : null} />}
      {payroll && <HomeTodoGroup title="Lương chờ chi" remote={payroll} items={payrollTodos} row={(todo) => <TodoRow key={todo.key} todo={todo} />}
        meta={(data) => `${data.sheets.length} bảng lương · ${vnd(data.total)}`}
        more={(data) => data.sheets.length > ROWS ? <p className={local.more}>Còn {data.sheets.length - ROWS} bảng lương khác ở màn Bảng lương.</p> : null} />}
      {loaded && !failed && count === 0 && (
        <div className={local.empty}>
          <span className={local.todoIcon} aria-hidden="true"><InterfaceIcon name="check" /></span>
          <strong>Không có việc cần xử lý</strong>
          <p>Khoản khách chuyển chờ xác nhận và lương chờ chi sẽ hiện ở đây.</p>
        </div>
      )}
    </ReportCard>
  );
}
