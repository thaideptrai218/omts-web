"use client";
import { useCallback } from "react";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { useRemote } from "@/features/operations/ui";
import { planRepository as workPlans } from "@/features/work-day-plans/repository";

export type Responsible = { accountId: string; name: string };

/**
 * The people who can be in charge of a raft's work, by zone: the caller and, for the Owner, the Zone Managers of the zone. A zone that cannot be read leaves its list empty (the line then keeps
 * the default person in charge, which the API picks).
 */
export function useLineResponsibles(zoneIds: readonly string[]) {
  const key = [...new Set(zoneIds.filter(Boolean))].sort().join(",");
  const remote = useRemote<Map<string, Responsible[]>>(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<Map<string, Responsible[]>>> => {
    const byZone = new Map<string, Responsible[]>(), ids = key ? key.split(",") : [];
    const results = await Promise.all(ids.map((zoneId) => workPlans.responsibles(zoneId, signal).catch(() => undefined)));
    for (const [index, result] of results.entries()) byZone.set(ids[index], result?.status === "success" ? result.data.map(({ accountId, name }) => ({ accountId, name })) : []);
    return { status: "success", data: byZone };
  }, [key]));
  return { ofZone: (zoneId: string): Responsible[] => remote.data?.get(zoneId) ?? [], loading: remote.loading };
}
