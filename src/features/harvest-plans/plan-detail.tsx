"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage, Subtabs } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import docStyles from "@/features/purchase-documents/purchases.module.css";
import { productHref } from "@/features/products/product-helpers";
import { LotLink } from "@/features/products/lot-link";
import { lotWeighHref, lotsHref } from "@/features/harvest-lots/lot-labels";
import { orderHref } from "@/features/sales-orders/order-labels";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { PLAN, type PlanAction, type PlanView } from "./contracts";
import type { PlanAccess } from "./plan-access";
import { PLANS_PATH, PlanStatus } from "./plan-labels";
import { planNextStepHint, planTotals } from "./plan-logic";
import { PlanLineActions } from "./plan-line-actions";
import { pendingOfPlan, PendingRequestsNotice } from "./plan-pending-requests";
import { confirmHarvestPlan, confirmWarnings } from "./plan-confirm-flow";
import { PlanWeighingTab } from "./plan-weighing-tab";
import { PlanWorkPlansTab, unlockedRaftsText } from "./plan-work-plans-tab";
import styles from "./plans.module.css";
import { errorText, planRepository, type Result } from "./repository";

type Tab = "info" | "staffing" | "weighing";

/** Under a harvested raft, the next step of its lot: weigh it while it has no kg, otherwise open it (its sheets, its invoice). */
function LotNextLink({ lot }: { lot: { lotCode: string; weighedKg?: number | null } }) {
  const weighed = lot.weighedKg != null;
  return <Link className={`${docStyles.link} ${docStyles.sub}`} href={weighed ? lotsHref(lot.lotCode) : lotWeighHref(lot.lotCode)}>{weighed ? "Mở lô thu hoạch" : "Cân hàng"}</Link>;
}
const tabs = [{ key: "info" as const, label: "Thông tin" }, { key: "staffing" as const, label: "Bè và nhân công" }, { key: "weighing" as const, label: "Cân và giao hàng" }];
const dash = (value: string | null | undefined) => value || "—";

/** The row opened under the list: the plan with its lines (rafts), and the buttons the API allows now, and under "Bè và nhân công" the work-day plan of each raft with its people. */
export function PlanDetailPanel({ id, access, onChanged }: { id: string; access: PlanAccess; onChanged(): void }) {
  const remote = useRemote(useCallback((signal: AbortSignal) => planRepository.detail(id, signal), [id]));
  const [tab, setTab] = useState<Tab>("info");
  if (remote.loading) return <div className={listStyles.detail}><Skeleton /></div>;
  if (remote.error || !remote.data) return <ListStateMessage error={remote.error ?? "Không tải được kế hoạch thu hoạch."} onRetry={remote.reload} retryLabel="Tải lại kế hoạch" />;
  return <section className={listStyles.detail} aria-label={`Chi tiết ${remote.data.code}`}>
    <Subtabs<Tab> label="Nội dung kế hoạch thu hoạch" tabs={tabs} value={tab} onChange={setTab} />
    {tab === "info" ? <Body key={remote.data.rowVersion} plan={remote.data} access={access} onChanged={() => { remote.reload(); onChanged(); }} />
      : tab === "staffing" ? <PlanWorkPlansTab plan={remote.data} onChanged={remote.refresh} /> : <PlanWeighingTab plan={remote.data} />}
  </section>;
}

function Body({ plan, access, onChanged }: { plan: PlanView; access: PlanAccess; onChanged(): void }) {
  const router = useRouter(), confirmation = useActionDialog(), { notify } = useToast();
  const [error, setError] = useState<string>(), [pending, setPending] = useState(false);
  const can = (action: PlanAction) => plan.allowedActions.includes(action);
  const totals = planTotals(plan.lines);
  const hint = planNextStepHint(plan.statusId, access.owner ? "owner" : "zone");
  // A plan cannot be confirmed while a raft's work-day plan is not locked; a raft short of people only warns.
  const unlocked = unlockedRaftsText(plan);
  // A purchase request behind an order is accepted before the plan is confirmed.
  const waiting = can("Confirm") ? pendingOfPlan(plan.orders) : [];

  async function run(work: () => Promise<Result<unknown> | "declined">, done: string, next?: string) {
    setPending(true); setError(undefined);
    const result = await work();
    setPending(false);
    if (result === "declined") return;
    if (result.status === "success") {
      const warnings = confirmWarnings(result.data);
      const description = [...warnings, ...(next ? [next] : [])].join(" ");
      notify({ tone: warnings.length ? "warning" : "success", title: done, ...(description ? { description } : {}) });
      onChanged();
    } else setError(errorText(result));
  }
  async function cancel() {
    const reason = await confirmation.prompt(`Hủy kế hoạch thu hoạch ${plan.code}? Nhập lý do hủy.`);
    if (reason) await run(() => planRepository.cancel(plan.id, reason, plan.rowVersion), `Đã hủy kế hoạch thu hoạch ${plan.code}.`);
  }
  async function confirmPlan() {
    if (!await confirmation.confirm(`Chốt kế hoạch thu hoạch ${plan.code}? Các bè chưa chốt lịch được chốt đội cùng lúc; sau đó các bè ghi nhận thu hoạch theo kế hoạch ngày làm.`)) return;
    // One call confirms the KHT and locks the rafts; a raft short of people comes back as a question (CONFIRM_SHORT) and the call is sent again.
    await run(() => confirmHarvestPlan(plan.id, plan.rowVersion, confirmation.confirm), `Đã chốt kế hoạch ${plan.code}.`, "Bước tiếp theo: đến ngày thu, bấm Ghi nhận thu hoạch ở từng bè rồi cân hàng ở lô thu hoạch.");
  }

  return <div className={listStyles.tabBody}>{confirmation.dialog}
    <header className={docStyles.head}><div><h3>{plan.code}</h3><PlanStatus statusId={plan.statusId} /></div></header>
    {hint && <p className="text-sm text-text-muted" data-testid="plan-next-step">{hint}</p>}
    <PendingRequestsNotice requests={waiting} />
    {unlocked && can("Confirm") && !waiting.length && <p className="text-sm text-warning" role="status" data-testid="plan-not-locked">{unlocked}. Bấm Chốt kế hoạch để chốt đội các bè cùng lúc, hoặc chốt lịch từng bè trước ở tab Bè và nhân công.</p>}
    <div className={`${docStyles.headFacts} ${styles.planFacts}`}>
      <div><span>Thời gian dự kiến:</span><strong>{viDateTime(plan.plannedAt)}</strong></div>
      <div><span>Vùng:</span>{plan.zones.length ? <strong className="flex flex-wrap gap-x-2">{plan.zones.map((zone) => <Link key={zone.id} className={docStyles.link} href={farmingReferenceHref("zone", { recordId: zone.id, search: zone.code })}>{zone.code}</Link>)}</strong> : <strong>—</strong>}</div>
      <div><span>Đơn đặt hàng:</span>{plan.orders.length ? <strong className="flex flex-wrap gap-x-2">{plan.orders.map((order) => <Link key={order.id} className={docStyles.link} href={orderHref(order.code)}>{order.code}</Link>)}</strong> : <strong>—</strong>}</div>
      <div><span>Người tạo:</span><strong>{dash(plan.createdBy?.name)}</strong></div>
      <div><span>Chốt lúc:</span><strong>{plan.assignedAt ? viDateTime(plan.assignedAt) : "—"}</strong></div>
      {plan.statusId === PLAN.cancelled
        ? <><div><span>Hủy lúc:</span><strong>{plan.cancelledAt ? viDateTime(plan.cancelledAt) : "—"}</strong></div>
          <div><span>Lý do hủy:</span><span className={docStyles.danger}>{dash(plan.cancelReason)}</span></div></>
        : <div><span>Hoàn thành lúc:</span><strong>{plan.completedAt ? viDateTime(plan.completedAt) : "—"}</strong></div>}
    </div>
    <div className={docStyles.innerScroll}><table className={docStyles.inner} aria-label="Dòng của kế hoạch thu hoạch"><thead><tr><th>Vùng</th><th>Bè</th><th>Sản phẩm</th><th className={docStyles.num}>Lồng dự kiến</th><th>Lô thu hoạch</th><th /></tr></thead>
      <tbody>{plan.lines.map((line) => <tr key={line.id}>
        <td>{line.zone.code}</td>
        <td><Link className={docStyles.link} href={farmingReferenceHref("raft", { zoneId: line.zone.id, recordId: line.raftId, search: line.raftCode })}>{line.raftCode}</Link>{line.note && <span className={docStyles.sub}>{line.note}</span>}</td>
        <td>{line.expectedProduct ? <><Link className={docStyles.link} href={productHref(line.expectedProduct.code)}>{line.expectedProduct.name} ({line.expectedProduct.code})</Link></> : "—"}</td>
        <td className={docStyles.num}>{line.expectedCageCount == null ? "—" : line.expectedCageCount.toLocaleString("vi-VN")}</td>
        <td>{line.lot ? <><LotLink className={docStyles.link} code={line.lot.lotCode} />{access.viewHarvests && <LotNextLink lot={line.lot} />}</> : "—"}</td>
        <td><PlanLineActions plan={plan} line={line} access={access} onChanged={onChanged} /></td>
      </tr>)}
      {!plan.lines.length && <tr><td colSpan={6} className={docStyles.empty}>Kế hoạch chưa có dòng nào.</td></tr>}</tbody></table></div>
    <div className={docStyles.foot}>
      <textarea className={docStyles.noteEdit} aria-label="Ghi chú" placeholder="Ghi chú..." readOnly value={plan.note ?? ""} />
      <div className={docStyles.sums}>
        <div><span>Số bè</span><span>{totals.rafts}</span></div>
        <div><span>Lồng dự kiến</span><span>{totals.cages == null ? "—" : totals.cages.toLocaleString("vi-VN")}</span></div>
        <div><span>Đã thu</span><span>{plan.progress.linesDone}/{plan.progress.lines} bè</span></div>
      </div>
    </div>
    <ErrorNotice error={error} />
    <footer className={listStyles.tabFooter}>
      <div>
        {access.create && <Button className="w-auto" variant="ghost" disabled={pending} onClick={() => router.push(`${PLANS_PATH}/new?copy=${plan.id}`)}><InterfaceIcon name="document" className="size-4" />Sao chép</Button>}
        {can("Cancel") && access.remove && <Button className="w-auto" variant="ghost" isPending={pending} onClick={() => void cancel()}><InterfaceIcon name="trash" className="size-4" />Hủy kế hoạch</Button>}
      </div>
      <div>
        {can("Edit") && access.edit && <Button className="w-auto" disabled={pending} onClick={() => router.push(`${PLANS_PATH}/${plan.id}/edit`)}><InterfaceIcon name="pencil" className="size-4" />Chỉnh sửa</Button>}
        {can("Confirm") && access.edit && <Button className="w-auto" disabled={pending || waiting.length > 0} onClick={() => void confirmPlan()}><InterfaceIcon name="check" className="size-4" />Chốt kế hoạch</Button>}
      </div>
    </footer>
  </div>;
}
