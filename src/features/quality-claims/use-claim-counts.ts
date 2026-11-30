"use client";
import { useCallback } from "react";
import { useRemote } from "@/features/operations/ui";
import { claimApi } from "./claim-repositories";

/** The red badge of the toolbar button: the claims that wait for the answer of the cooperative. A failed read shows no badge rather than a wrong one; `refresh` reads again without blanking it. */
export function useAwaitingClaimCount(enabled: boolean) {
  const remote = useRemote(useCallback((signal: AbortSignal) => enabled ? claimApi.counts(signal) : Promise.resolve({ status: "success" as const, data: null }), [enabled]));
  return { count: remote.data?.awaitingResponse ?? 0, refresh: remote.refresh };
}
