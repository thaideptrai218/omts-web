"use client";
import { useCallback } from "react";
import { createOperationsRepository } from "@/features/operations/repository";
import { useRemote } from "@/features/operations/ui";
import { lotsForSale } from "@/features/sales-invoices/contracts";
import { stockLotsOf, type StockLot } from "./request-flow";

const invoices = createOperationsRepository("sales-invoices");

/** The weighed lots that still hold free kg of a product, for a request sold from stock instead of a new harvest. Read only while `enabled`. */
export function useStockLots(productId: string, enabled: boolean) {
  return useRemote(useCallback(async (signal: AbortSignal) => {
    if (!enabled) return { status: "success" as const, data: [] as StockLot[] };
    const result = await invoices.read("lots", {}, lotsForSale, signal);
    return result.status === "success" ? { ...result, data: stockLotsOf(result.data.lots, productId) } : result;
  }, [productId, enabled]));
}
