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
  const lots = useRemote<boolean | null>(useCallback(async (signal: AbortSignal) => {
    if (!open || !canInvoice) return none<boolean>();
    const result = await invoiceEditorRepository.lots(order.id, signal);
    return result.status === "success" ? { status: "success", data: result.data.lots.some((lot) => lot.remainingKg > 0) } : result;
  }, [open, canInvoice, order.id]));
  const hasWeighedLots = lots.error ? true : lots.data === true;
  const links = { plan: planHref, invoice: invoiceHref };
  return {
    steps: progressSteps(order, plan.data ?? undefined, links),
    stage: orderStage(order, hasWeighedLots) as OrderStage,
    /** The weighed lots are still being looked up: the invoice button waits. */
    lotsLoading: open && canInvoice && lots.loading,
    hasWeighedLots,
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
