"use client";
import Link from "next/link";
import { useCallback } from "react";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { invoiceHref } from "@/features/customers/customer-links";
import { planHref } from "@/features/harvest-plans/plan-labels";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { planRepository } from "@/features/harvest-plans/repository";
import { useRemote } from "@/features/operations/ui";
import { invoiceEditorRepository } from "@/features/sales-invoice-editor/repository";
import type { OrderView } from "./contracts";
import { activePlanOf, orderStage, progressSteps, type OrderStage, type ProgressStep, type StripPlan } from "./order-progress-logic";
import styles from "./order-progress.module.css";

const none = <T,>(): Promise<WorkspaceResult<T | null>> => Promise.resolve({ status: "success", data: null });

/**
 * What the row of an order needs to show where the order stands: the plan that serves it (read when the caller may view plans) and whether weighed lots with kg left wait to be invoiced
 * (read for who may make the invoice). A read that fails leaves its steps blank; a failed lots read does not lock the invoice, whose editor says what is wrong.
 */
export function useOrderProgress(order: OrderView, canInvoice: boolean) {
  const planAccess = usePlanAccess(), ref = activePlanOf(order), open = orderStage(order, true) !== "none";
  const plan = useRemote<StripPlan | null>(useCallback(async (signal: AbortSignal) => {
    if (!ref || !planAccess.view) return none<StripPlan>();
    return planRepository.detail(ref.id, signal);
  }, [ref, planAccess.view]));
  // The lots of the order (from the plan that serves it) lead the stage; any other weighed lot may still be sold (an invoice may take any lot), so it only unlocks "Tạo hóa đơn" beside the plan button.
  const lots = useRemote<{ own: boolean; any: boolean } | null>(useCallback(async (signal: AbortSignal) => {
    if (!open || !canInvoice) return none<{ own: boolean; any: boolean }>();
    const result = await invoiceEditorRepository.lots(order.id, signal);
    if (result.status !== "success") return result;
    // Kg held back for the sheets of other orders are not free to sell; a sheet of this order that is ready counts as a lot of its own to invoice.
    const left = result.data.lots.filter((lot) => (lot.freeKg ?? lot.remainingKg) > 0), sheetReady = (result.data.orderSheets ?? []).some((sheet) => sheet.canInvoice);
    return { status: "success", data: { own: sheetReady || left.some((lot) => lot.suggested === true), any: sheetReady || left.length > 0 } };
  }, [open, canInvoice, order.id]));
  const hasWeighedLots = lots.error ? true : lots.data?.own === true;
  const anyWeighedLots = lots.error ? true : lots.data?.any === true;
  const links = { plan: planHref, invoice: invoiceHref };
  return {
    steps: progressSteps(order, plan.data ?? undefined, links),
    stage: orderStage(order, hasWeighedLots) as OrderStage,
    /** The weighed lots are still being looked up: the invoice button waits. */
    lotsLoading: open && canInvoice && lots.loading,
    hasWeighedLots,
    /** Weighed lots with kg left anywhere: the invoice can be made before the order's own plan is harvested. */
    anyWeighedLots,
    planAccess: planAccess.view,
  };
}

/** Đặt → KHT → Nhân công n/m → Đã thu x/y bè → Đã cân kg → Hóa đơn: each step shows where the order stands, the first one not done is the one in hand. */
export function OrderProgressStrip({ steps }: { steps: readonly ProgressStep[] }) {
  const current = steps.findIndex((step) => !step.done);
  return <ol className={styles.strip} aria-label="Tiến độ của đơn đặt hàng">{steps.map((step, index) =>
    <li key={step.key} className={`${styles.step} ${step.done ? styles.done : index === current ? styles.current : ""}`.trim()} aria-current={index === current ? "step" : undefined}>
      <span className={styles.label}>{step.label}</span>
      {step.href ? <Link className={styles.value} href={step.href}>{step.value}</Link> : <span className={styles.value}>{step.value}</span>}
    </li>)}</ol>;
}
