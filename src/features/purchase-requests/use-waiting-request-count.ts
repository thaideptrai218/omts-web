"use client";
import { useCallback } from "react";
import { useRemote } from "@/features/operations/ui";
import { countWaitingRequests } from "./request-repository";

/** The red badge of the toolbar button: the requests waiting for the cooperative. A failed read shows no badge rather than a wrong one; `refresh` reads again without blanking it. */
export function useWaitingRequestCount(enabled: boolean) {
  const remote = useRemote(useCallback((signal: AbortSignal) => enabled ? countWaitingRequests(signal) : Promise.resolve({ status: "success" as const, data: 0 }), [enabled]));
  return { count: remote.data ?? 0, refresh: remote.refresh };
}
