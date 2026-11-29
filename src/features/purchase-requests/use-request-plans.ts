"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { planRepository } from "@/features/harvest-plans/repository";
import type { PurchaseRequest } from "@/features/operations/new-module-contracts";
import { orderRepository } from "@/features/sales-orders/repository";
import { activePlanOf } from "@/features/sales-orders/order-progress-logic";
import { harvestPlanInfo, workDayPlanInfo, type PlanState } from "./request-flow";

/** The harvest plan (KHT) that serves the order of a request. The request view does not say whether it is staffed, so it is read from the order and then the plan. */
async function readHarvestPlan(orderId: string, signal: AbortSignal): Promise<PlanState> {
  const order = await orderRepository.detail(orderId, signal);
  if (order.status !== "success") return "unknown";
  const ref = activePlanOf(order.data);
  if (!ref) return "none";
  const plan = await planRepository.detail(ref.id, signal);
  return plan.status === "success" ? harvestPlanInfo(plan.data) : "unknown";
}

/**
 * Who harvests each request: its own work day plan when the view has one (made in the mobile app), else the KHT of its order, read once per order for the requests handed in `wanted`
 * (the rows in view). `planOf` answers "loading" until read, and "unknown" when the account may not view plans or the read failed (the API then judges the acceptance).
 * `reload` reads them again after something changed.
 */
export function useRequestPlans(wanted: readonly PurchaseRequest[]) {
  const planAccess = usePlanAccess();
  const [read, setRead] = useState<Record<string, PlanState>>({}), [generation, setGeneration] = useState(0);
  const started = useRef(new Set<string>()), finished = useRef(new Set<string>());
  const orderIds = [...new Set(wanted.flatMap((request) => request.workPlan || !request.salesOrderId ? [] : [request.salesOrderId]))].sort().join(",");

  useEffect(() => {
    if (!planAccess.view || !orderIds) return;
    const controller = new AbortController(), mine: string[] = [], startedIds = started.current, finishedIds = finished.current;
    for (const orderId of orderIds.split(",")) {
      if (startedIds.has(orderId)) continue;
      startedIds.add(orderId); mine.push(orderId);
      void readHarvestPlan(orderId, controller.signal).then((state) => {
        if (controller.signal.aborted) return;
        finishedIds.add(orderId);
        setRead((current) => ({ ...current, [orderId]: state }));
      });
    }
    // Reads cut short by a page change start again when their row comes back into view.
    return () => { controller.abort(); for (const orderId of mine) if (!finishedIds.has(orderId)) startedIds.delete(orderId); };
  }, [orderIds, planAccess.view, generation]);

  const planOf = useCallback((request: PurchaseRequest): PlanState => {
    if (request.workPlan) return workDayPlanInfo(request.workPlan);
    if (!request.salesOrderId) return "none";
    if (!planAccess.view) return "unknown";
    return read[request.salesOrderId] ?? (orderIds.includes(request.salesOrderId) ? "loading" : "unknown");
  }, [read, planAccess.view, orderIds]);
  const reload = useCallback(() => { started.current.clear(); finished.current.clear(); setRead({}); setGeneration((value) => value + 1); }, []);
  return { planOf, reload };
}
