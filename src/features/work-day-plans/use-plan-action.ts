"use client";
import { useEffect, useRef, useState } from "react";
import type { WorkDayPlan } from "./contracts";
import { planError, type Result } from "./repository";

/**
 * One write at a time: while it runs `pending` is true, and a failure is worded by `planError` into `error`. `quiet` leaves the error out for a call whose failure the caller
 * answers itself (the move question of MSG-LABOR-06). A transport failure (offline, session gone) is a failure too, never an unhandled rejection.
 */
export function usePlanAction() {
  const [pending, setPending] = useState(false), [error, setError] = useState<string>();
  const active = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function run(work: () => Promise<Result<WorkDayPlan>>, quiet = false): Promise<Result<WorkDayPlan> | undefined> {
    if (active.current) return undefined;
    active.current = true; setPending(true); setError(undefined);
    let result: Result<WorkDayPlan>;
    try { result = await work(); } catch { result = { status: "error", httpStatus: 0, uncertain: true }; }
    active.current = false;
    if (!mounted.current) return result;
    setPending(false);
    if (result.status !== "success" && !quiet) setError(planError(result));
    return result;
  }
  return { run, pending, error, setError };
}
