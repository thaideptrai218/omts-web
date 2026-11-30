"use client";
import { useSyncExternalStore } from "react";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { operationError } from "@/features/operations/ui";
import type { CageSheet } from "./cage-contracts";
import { cageErrorText } from "./cage-weighing-math";
import { lotRepository } from "./repository";

/**
 * Every cage write of a lot (add, correct, remove) goes through one queue per lot, so the answers (each the whole sheet) arrive in the order the writes were sent and a correction never races an add.
 * The queue lives at module level, keyed by the lot: closing the tab or the dialog does not lose a cage that is still waiting or has failed, and reopening the lot shows it again. A cage the user typed
 * is never dropped: a failed one stays (with its error) until it is sent again or discarded by the user. Each queued cage has its own `clientOperationId`, kept on every retry, so the API weighs it once.
 */
export type QueuedCage = {
  key: string; lotId: string; zoneId: string; operationId: string;
  /** The slot (Lồng N) the cage was typed for; absent after the API refused the slot and the cage was sent again for the lowest free one. */
  number?: number; kg: number; productId?: string;
  status: "waiting" | "saving" | "failed"; error?: string;
};

type LotQueue = { entries: readonly QueuedCage[]; chain: Promise<void>; sheet?: CageSheet };
const queues = new Map<string, LotQueue>();
const listeners = new Set<() => void>();
const NONE: readonly QueuedCage[] = [];
const emit = () => { for (const listener of listeners) listener(); syncLeaveWarning(); };
const queueOf = (lotId: string): LotQueue => { let queue = queues.get(lotId); if (!queue) { queue = { entries: NONE, chain: Promise.resolve() }; queues.set(lotId, queue); } return queue; };
const setEntries = (lotId: string, entries: readonly QueuedCage[]) => { queueOf(lotId).entries = entries.length ? entries : NONE; emit(); };
const patchEntry = (lotId: string, key: string, change: Partial<QueuedCage>) => setEntries(lotId, queueOf(lotId).entries.map((entry) => entry.key === key ? { ...entry, ...change } : entry));
const dropEntry = (lotId: string, key: string) => setEntries(lotId, queueOf(lotId).entries.filter((entry) => entry.key !== key));

/** The cages of the lot still waiting to be saved or failed, oldest first. */
export const queuedCages = (lotId: string): readonly QueuedCage[] => queues.get(lotId)?.entries ?? NONE;
/** The newest sheet a queued write got back; it is newer than what a read made before that write can say. */
export const latestSheet = (lotId: string): CageSheet | undefined => queues.get(lotId)?.sheet;
/** Forget the sheet kept from earlier writes (the screen is about to read a fresh one). */
export function forgetSheet(lotId: string) { const queue = queues.get(lotId); if (queue && !queue.entries.length) queue.sheet = undefined; }

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useQueuedCages = (lotId: string) => useSyncExternalStore(subscribe, () => queuedCages(lotId), () => NONE);
export const useLatestSheet = (lotId: string) => useSyncExternalStore(subscribe, () => latestSheet(lotId), () => undefined);

// Leaving the page with cages not saved yet loses them: ask first, as long as any lot has one.
function leaveWarning(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
let warning = false;
function syncLeaveWarning() {
  if (typeof window === "undefined") return;
  const pending = [...queues.values()].some((queue) => queue.entries.length > 0);
  if (pending && !warning) { window.addEventListener("beforeunload", leaveWarning); warning = true; }
  if (!pending && warning) { window.removeEventListener("beforeunload", leaveWarning); warning = false; }
}

function failure(result: Exclude<WorkspaceResult<unknown>, { status: "success" }>) {
  return cageErrorText(result, "cage") ?? (result.httpStatus === 0 ? "Chưa gửi được, mạng đang chập chờn. Số vừa nhập vẫn còn, bấm Gửi lại." : operationError(result));
}
async function guarded<T>(call: () => Promise<WorkspaceResult<T>>): Promise<WorkspaceResult<T>> {
  try { return await call(); } catch { return { status: "error", httpStatus: 0, uncertain: true }; }
}
function apply(lotId: string, sheet: CageSheet) { queueOf(lotId).sheet = sheet; emit(); }
const enqueue = (lotId: string, job: () => Promise<void>) => { const queue = queueOf(lotId); queue.chain = queue.chain.then(job, job); return queue.chain; };

async function save(lotId: string, key: string) {
  let entry = queuedCages(lotId).find((item) => item.key === key);
  if (!entry || entry.status === "saving") return;
  patchEntry(lotId, key, { status: "saving", error: undefined });
  for (;;) {
    entry = queuedCages(lotId).find((item) => item.key === key);
    if (!entry) return;
    const body = { kg: entry.kg, clientOperationId: entry.operationId, ...(entry.productId ? { productId: entry.productId } : {}), ...(entry.number != null ? { number: entry.number } : {}) };
    const result = await guarded(() => lotRepository.addCage(entry!.lotId, entry!.zoneId, body));
    if (result.status === "success") { apply(lotId, result.data); dropEntry(lotId, key); return; }
    // The slot was taken meanwhile: send the same cage again, same operation id, and let the API pick the lowest free slot.
    if (result.httpStatus === 400 && result.problem?.field?.toLowerCase() === "number" && entry.number != null) { patchEntry(lotId, key, { number: undefined }); continue; }
    patchEntry(lotId, key, { status: "failed", error: failure(result) });
    return;
  }
}

/** Queue a cage typed for a slot: it shows at once as "đang lưu…" and is saved after the writes before it. */
export function queueCage(lotId: string, zoneId: string, cage: { number: number; kg: number; productId?: string }): string {
  const key = crypto.randomUUID();
  setEntries(lotId, [...queuedCages(lotId), { key, lotId, zoneId, operationId: crypto.randomUUID(), status: "waiting", ...cage }]);
  void enqueue(lotId, () => save(lotId, key));
  return key;
}
/** Send a failed cage again with the same operation id. */
export function retryCage(lotId: string, key: string) {
  const entry = queuedCages(lotId).find((item) => item.key === key);
  if (!entry || entry.status !== "failed") return;
  patchEntry(lotId, key, { status: "waiting", error: undefined });
  void enqueue(lotId, () => save(lotId, key));
}
/** The user gives a failed cage up. */
export const discardCage = (lotId: string, key: string) => dropEntry(lotId, key);

/** What a queued correction or removal came to: a refusal in words, or `gone` when the API no longer knows the cage (404), so the sheet on screen is out of date and must be read again. */
export type WriteOutcome = { refusal?: string; gone?: boolean };
/** A correction or a removal, in the same line as the adds. A removal sent again for a cage that is already gone counts as done. */
export function queueWrite(lotId: string, call: () => Promise<WorkspaceResult<CageSheet>>): Promise<WriteOutcome> {
  return new Promise((resolve) => {
    void enqueue(lotId, async () => {
      const result = await guarded(call);
      if (result.status === "success") { apply(lotId, result.data); resolve({}); } else resolve({ refusal: failure(result), ...(result.httpStatus === 404 ? { gone: true } : {}) });
    });
  });
}

/** For tests: forget every queue. */
export function resetCageQueues() { queues.clear(); emit(); }
