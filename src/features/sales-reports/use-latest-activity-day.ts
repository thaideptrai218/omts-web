"use client";
import { useCallback, useMemo } from "react";
import { createOperationsRepository } from "@/features/operations/repository";
import { useRemote } from "@/features/operations/ui";
import { endOfDayReport } from "./end-of-day-contracts";

const vietnamDay = (stamp: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(stamp));

/** The latest day, within the year before `today`, that has a sales document or a cash book line; asked for only while `enabled`. */
export function useLatestActivityDay(enabled: boolean, today: string) {
  const repo = useMemo(() => createOperationsRepository("end-of-day-report"), []);
  const remote = useRemote<string | undefined>(useCallback(async (signal: AbortSignal) => {
    if (!enabled) return { status: "success" as const, data: undefined };
    const start = new Date(`${today}T00:00:00Z`); start.setUTCDate(start.getUTCDate() - 364);
    const window = { from: `${start.toISOString().slice(0, 10)}T00:00`, to: `${today}T23:59` };
    const [sales, money] = await Promise.all(["sales", "money"].map(concern => repo.read("report", { concern, ...window }, endOfDayReport, signal)));
    const stamps = [
      ...(sales.status === "success" ? sales.data.sales?.groups.flatMap(group => group.rows.map(row => row.at)) ?? [] : []),
      ...(money.status === "success" ? money.data.money?.entries.map(entry => entry.at) ?? [] : []),
    ];
    return { status: "success" as const, data: stamps.map(vietnamDay).sort().at(-1) };
  }, [enabled, repo, today]));
  return remote.data;
}