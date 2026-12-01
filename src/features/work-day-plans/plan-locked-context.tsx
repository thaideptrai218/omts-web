"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { WorkDayPlan } from "./contracts";

const PlanLockedContext = createContext<((plan: WorkDayPlan) => void) | undefined>(undefined);

/**
 * Tells the screen that opened a record form from a plan when "Chốt lịch ngay" inside the form locks that plan, so the plan behind the form (its status, its record button) is the locked one
 * and not the one read before. A lock of any other plan (the check-in gate of a crew member can name another) is not passed on.
 */
export function PlanLockedProvider({ planId, onLocked, children }: { planId: string; onLocked(plan: WorkDayPlan): void; children: ReactNode }) {
  return <PlanLockedContext.Provider value={(locked) => { if (locked.id === planId) onLocked(locked); }}>{children}</PlanLockedContext.Provider>;
}

/** The function `LockNowButton` calls with the plan it locked; undefined outside a `PlanLockedProvider`. */
export const usePlanLocked = () => useContext(PlanLockedContext);
