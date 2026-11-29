"use client";
import { useCallback } from "react";
import { useRemote } from "@/features/operations/ui";
import { IN_USE, type ProductRow } from "@/features/products/contracts";
import { productRepository } from "@/features/products/repository";

/** The oyster kinds a cycle can farm: the products in use, plus the one the cycle already has (it stays allowed even if no longer sold). */
export function useCycleProducts(current?: { id?: string | null; name?: string | null }) {
  const remote = useRemote<ProductRow[]>(useCallback((signal: AbortSignal) => productRepository.all({}, signal), []));
  const list = (remote.data ?? []).filter(product => product.statusId === IN_USE || product.id === current?.id);
  const products = current?.id && !list.some(product => product.id === current.id)
    ? [{ id: current.id, code: "", name: current.name ?? "Loại hàu của chu kỳ", unitPrice: null, statusId: 0, status: "", rowVersion: "", unit: "kg", units: [], createdAt: "" } as ProductRow, ...list] : list;
  return { products, loading: remote.loading, error: remote.error, reload: remote.reload };
}
